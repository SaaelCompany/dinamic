package ru.saael.dynamicfields.sla.service;

import com.atlassian.jira.component.ComponentAccessor;
import com.atlassian.jira.config.properties.APKeys;
import com.atlassian.jira.config.properties.ApplicationProperties;
import com.atlassian.jira.issue.Issue;
import com.atlassian.jira.issue.IssueManager;
import com.atlassian.jira.permission.GlobalPermissionKey;
import com.atlassian.jira.permission.ProjectPermissions;
import com.atlassian.jira.project.Project;
import com.atlassian.jira.project.ProjectManager;
import com.atlassian.jira.security.GlobalPermissionManager;
import com.atlassian.jira.security.JiraAuthenticationContext;
import com.atlassian.jira.security.PermissionManager;
import com.atlassian.jira.user.ApplicationUser;
import com.atlassian.plugin.spring.scanner.annotation.imports.ComponentImport;
import com.atlassian.servicedesk.api.ServiceDesk;
import com.atlassian.servicedesk.api.ServiceDeskService;
import com.atlassian.servicedesk.api.ServiceDeskServiceException;
import com.atlassian.servicedesk.api.request.CustomerRequest;
import com.atlassian.servicedesk.api.request.ServiceDeskCustomerRequestService;
import com.atlassian.servicedesk.api.sla.info.SlaInformation;
import com.atlassian.servicedesk.api.sla.info.SlaInformationCompletedCycle;
import com.atlassian.servicedesk.api.sla.info.SlaInformationOngoingCycle;
import com.atlassian.servicedesk.api.sla.info.SlaInformationQuery;
import com.atlassian.servicedesk.api.sla.info.SlaInformationService;
import com.atlassian.servicedesk.api.sla.metrics.TimeMetric;
import com.atlassian.servicedesk.api.sla.metrics.TimeMetricService;
import com.atlassian.servicedesk.api.util.paging.PagedResponse;
import com.atlassian.servicedesk.api.util.paging.SimplePagedRequest;
import ru.saael.dynamicfields.sla.PortalSlaException;
import ru.saael.dynamicfields.sla.dto.PortalDtos.BulkKeys;
import ru.saael.dynamicfields.sla.dto.PortalDtos.BulkView;
import ru.saael.dynamicfields.sla.dto.PortalDtos.CatalogMetric;
import ru.saael.dynamicfields.sla.dto.PortalDtos.ConfigView;
import ru.saael.dynamicfields.sla.dto.PortalDtos.CycleView;
import ru.saael.dynamicfields.sla.dto.PortalDtos.JiraTexts;
import ru.saael.dynamicfields.sla.dto.PortalDtos.MetricView;
import ru.saael.dynamicfields.sla.dto.PortalDtos.PortalView;
import ru.saael.dynamicfields.sla.dto.PortalDtos.ProjectItem;
import ru.saael.dynamicfields.sla.dto.PortalDtos.StatusView;
import ru.saael.dynamicfields.sla.layout.LayoutCodec;
import ru.saael.dynamicfields.sla.layout.LayoutSanitizer;
import ru.saael.dynamicfields.sla.layout.PortalSlaLayout;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.inject.Inject;
import javax.inject.Named;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

@Named
public class PortalSlaService {

    private static final Logger log = LoggerFactory.getLogger(PortalSlaService.class);
    private static final Pattern PROJECT_KEY = Pattern.compile("^[A-Za-z][A-Za-z0-9]{1,31}$");
    private static final Pattern ISSUE_KEY = Pattern.compile("^[A-Z][A-Z0-9]+-\\d+$");

    private final LayoutStore layoutStore;
    private final JiraAuthenticationContext authenticationContext;
    private final ApplicationProperties applicationProperties;
    private final IssueManager issueManager;
    private final ProjectManager projectManager;
    private final PermissionManager permissionManager;
    private final GlobalPermissionManager globalPermissionManager;
    private final ServiceDeskService serviceDeskService;
    private final ServiceDeskCustomerRequestService customerRequestService;
    private final SlaInformationService slaInformationService;
    private final TimeMetricService timeMetricService;

    @Inject
    public PortalSlaService(LayoutStore layoutStore,
                            @ComponentImport JiraAuthenticationContext authenticationContext,
                            @ComponentImport ApplicationProperties applicationProperties,
                            @ComponentImport IssueManager issueManager,
                            @ComponentImport ProjectManager projectManager,
                            @ComponentImport PermissionManager permissionManager,
                            @ComponentImport GlobalPermissionManager globalPermissionManager) {
        this.layoutStore = layoutStore;
        this.authenticationContext = authenticationContext;
        this.applicationProperties = applicationProperties;
        this.issueManager = issueManager;
        this.projectManager = projectManager;
        this.permissionManager = permissionManager;
        this.globalPermissionManager = globalPermissionManager;
        // Resolve JSM SLA APIs via ComponentAccessor — not @ComponentImport.
        // Hard Spring imports prevent the whole plugin from enabling when a host
        // service is missing, delayed, or registered under a different contract.
        this.serviceDeskService = osgi(ServiceDeskService.class);
        this.customerRequestService = osgi(ServiceDeskCustomerRequestService.class);
        this.slaInformationService = osgi(SlaInformationService.class);
        this.timeMetricService = osgi(TimeMetricService.class);
        if (!slaApisAvailable()) {
            log.warn("JSM SLA APIs are unavailable; portal core will enable, SLA REST returns 503");
        }
    }

    private static <T> T osgi(Class<T> type) {
        try {
            T instance = ComponentAccessor.getOSGiComponentInstanceOfType(type);
            if (instance == null) {
                instance = ComponentAccessor.getComponentOfType(type);
            }
            return instance;
        } catch (RuntimeException ex) {
            log.warn("Cannot resolve JSM service {}", type.getName());
            log.debug("JSM service lookup failed", ex);
            return null;
        }
    }

    private boolean slaApisAvailable() {
        return serviceDeskService != null
                && customerRequestService != null
                && slaInformationService != null
                && timeMetricService != null;
    }

    private void requireSlaApis() {
        if (!slaApisAvailable()) {
            throw new PortalSlaException(503, "sla-unavailable");
        }
    }

    public String portalJson(ApplicationUser user, String issueKey) {
        Visible visible = requireVisible(user, issueKey);
        return LayoutCodec.write(buildView(user, visible.issue, visible.request, null));
    }

    public String bulkJson(ApplicationUser user, String json) {
        if (user == null) {
            throw new PortalSlaException(401, "auth");
        }
        BulkKeys body;
        try {
            body = LayoutCodec.parse(json, BulkKeys.class);
        } catch (RuntimeException ex) {
            throw new PortalSlaException(400, "invalid-json");
        }
        BulkView bulk = new BulkView();
        bulk.locale = localeTag();
        bulk.items = new ArrayList<PortalView>();
        if (body.keys == null) {
            return LayoutCodec.write(bulk);
        }
        Set<String> seen = new HashSet<String>();
        for (int i = 0; i < body.keys.size() && bulk.items.size() < 30; i++) {
            String raw = body.keys.get(i);
            if (raw == null) {
                continue;
            }
            String key = raw.trim().toUpperCase(Locale.US);
            if (!seen.add(key)) {
                continue;
            }
            try {
                Visible visible = requireVisible(user, key);
                // Same blocks as the request card; the portal renders them densely in the list.
                bulk.items.add(buildView(user, visible.issue, visible.request, null));
            } catch (PortalSlaException ex) {
                log.debug("Skipping request {} for the portal list", key);
            }
        }
        return LayoutCodec.write(bulk);
    }

    /**
     * Site-wide SLA appearance for the portal designer (one look for every project).
     */
    public String configJsonGlobal(ApplicationUser user) {
        requireLoggedIn(user);
        ConfigView view = new ConfigView();
        view.jiraHoursPerDay = trackingHours();
        view.jiraDaysPerWeek = trackingDays();
        view.projectKey = "";
        view.projectName = "Все проекты";
        view.catalog = new ArrayList<CatalogMetric>();
        LayoutStore.Stored global = layoutStore.loadGlobal();
        if (global.corrupt) {
            view.layout = layoutStore.defaults();
            view.warning = "corrupt";
        } else if (global.layout != null) {
            view.layout = global.layout;
        } else {
            view.layout = layoutStore.defaults();
        }
        lockPlacement(view.layout);
        return LayoutCodec.write(view);
    }

    /**
     * Per-project SLA layout for the portal designer. Empty projectKey → site-wide config.
     * Falls back to global template, then defaults.
     */
    public String configJson(ApplicationUser user, String projectKey) {
        requireLoggedIn(user);
        if (projectKey == null || projectKey.trim().length() == 0) {
            return configJsonGlobal(user);
        }
        Project project = requireServiceProjectAdmin(user, projectKey);
        ConfigView view = new ConfigView();
        view.jiraHoursPerDay = trackingHours();
        view.jiraDaysPerWeek = trackingDays();
        view.projectKey = project.getKey();
        view.projectName = project.getName();
        LayoutStore.Stored stored = layoutStore.loadProject(project.getId().longValue());
        if (stored.corrupt) {
            view.layout = layoutStore.defaults();
            view.warning = "corrupt";
        } else if (stored.layout != null) {
            view.layout = stored.layout;
        } else {
            LayoutStore.Stored global = layoutStore.loadGlobal();
            view.layout = global.layout != null ? global.layout : layoutStore.defaults();
            if (view.warning == null && global.layout != null) {
                view.warning = "using-global-fallback";
            }
        }
        lockPlacement(view.layout);
        view.catalog = new ArrayList<CatalogMetric>();
        List<CatalogMetric> metrics = catalog(user, project);
        if (metrics == null) {
            if (view.warning == null) {
                view.warning = "metrics-unavailable";
            }
        } else {
            view.catalog = metrics;
        }
        return LayoutCodec.write(view);
    }

    public void saveProject(ApplicationUser user, String projectKey, String json) {
        Project project = requireServiceProjectAdmin(user, projectKey);
        PortalSlaLayout parsed;
        try {
            parsed = LayoutCodec.parse(json);
        } catch (RuntimeException ex) {
            throw new PortalSlaException(400, "invalid-json");
        }
        lockPlacement(parsed);
        LayoutSanitizer.Result result = LayoutSanitizer.sanitize(parsed);
        if (!result.ok()) {
            throw new PortalSlaException(400, "invalid-layout", result.errors);
        }
        lockPlacement(result.layout);
        layoutStore.saveProject(project.getId().longValue(), result.layout);
    }

    /** @deprecated Prefer {@link #saveProject}; kept for older designer clients without projectKey. */
    public void saveGlobal(ApplicationUser user, String json) {
        requireLoggedIn(user);
        PortalSlaLayout parsed;
        try {
            parsed = LayoutCodec.parse(json);
        } catch (RuntimeException ex) {
            throw new PortalSlaException(400, "invalid-json");
        }
        lockPlacement(parsed);
        LayoutSanitizer.Result result = LayoutSanitizer.sanitize(parsed);
        if (!result.ok()) {
            throw new PortalSlaException(400, "invalid-layout", result.errors);
        }
        lockPlacement(result.layout);
        layoutStore.saveGlobal(result.layout);
    }

    public String previewJson(ApplicationUser user, String issueKey) {
        requireLoggedIn(user);
        Issue issue = requireIssue(issueKey);
        return LayoutCodec.write(buildView(user, issue, null, null));
    }

    public List<ProjectItem> listProjects(ApplicationUser user) {
        List<ProjectItem> items = new ArrayList<ProjectItem>();
        if (user == null || serviceDeskService == null) {
            return items;
        }
        int start = 0;
        while (start < 500) {
            PagedResponse<ServiceDesk> page;
            try {
                page = serviceDeskService.getServiceDesks(user, false, SimplePagedRequest.paged(start, 50));
            } catch (RuntimeException ex) {
                log.warn("Cannot list service projects", ex);
                break;
            }
            if (page == null || page.getResults() == null || page.getResults().isEmpty()) {
                break;
            }
            for (int i = 0; i < page.getResults().size(); i++) {
                ServiceDesk desk = page.getResults().get(i);
                Project project = projectManager.getProjectObj(Long.valueOf(desk.getProjectId()));
                if (project == null || !isProjectAdmin(user, project)) {
                    continue;
                }
                ProjectItem item = new ProjectItem();
                item.key = project.getKey();
                item.name = project.getName();
                items.add(item);
            }
            if (!page.hasNextPage()) {
                break;
            }
            int size = page.getResults().size();
            if (size <= 0) {
                break;
            }
            start += size;
        }
        return items;
    }

    public Project requireEditorProject(ApplicationUser user, String projectKey) {
        return requireServiceProjectAdmin(user, projectKey);
    }

    private PortalView buildView(ApplicationUser user, Issue issue, CustomerRequest request, String onlyZone) {
        Project project = projectManager.getProjectObj(issue.getProjectId());
        PortalSlaLayout layout = layoutFor(project);
        PortalView view = new PortalView();
        view.issueKey = issue.getKey();
        view.locale = localeTag();
        view.hoursPerDay = resolvedHours(layout);
        view.daysPerWeek = resolvedDays(layout);
        view.refreshSeconds = 60;
        view.status = statusOf(user, issue, request);
        view.selectors = layout == null || layout.selectors == null
                ? new HashMap<String, List<String>>()
                : layout.selectors;
        view.metrics = new ArrayList<MetricView>();
        if (layout == null || !Boolean.TRUE.equals(layout.enabled) || layout.blocks == null || layout.blocks.isEmpty()) {
            view.enabled = false;
            view.blocks = new ArrayList<PortalSlaLayout.Block>();
            return view;
        }
        PortalSlaLayout effective = onlyZone == null ? layout : filterZone(layout, onlyZone);
        view.enabled = true;
        view.blocks = effective.blocks;
        view.refreshSeconds = minRefresh(effective.blocks);
        if (!effective.blocks.isEmpty() && project != null) {
            view.metrics = loadMetrics(user, project, issue, effective);
        }
        return view;
    }

    private PortalSlaLayout layoutFor(Project project) {
        // One appearance for every project: site-wide config wins.
        // Legacy per-project layouts remain only as fallback when global is empty.
        LayoutStore.Stored global = layoutStore.loadGlobal();
        if (global.layout != null) {
            lockPlacement(global.layout);
            return global.layout;
        }
        if (project != null && project.getId() != null) {
            LayoutStore.Stored projectLayout = layoutStore.loadProject(project.getId().longValue());
            if (projectLayout.layout != null) {
                lockPlacement(projectLayout.layout);
                return projectLayout.layout;
            }
        }
        PortalSlaLayout layout = layoutStore.defaults();
        lockPlacement(layout);
        return layout;
    }

    private void requireLoggedIn(ApplicationUser user) {
        if (user == null) {
            throw new PortalSlaException(401, "auth");
        }
    }

    private Project requireReadableServiceProject(ApplicationUser user, String projectKey) {
        String key = projectKey == null ? "" : projectKey.trim().toUpperCase(Locale.US);
        if (!PROJECT_KEY.matcher(key).matches()) {
            throw new PortalSlaException(404, "not-found");
        }
        Project project = projectManager.getProjectByCurrentKey(key);
        if (project == null) {
            throw new PortalSlaException(404, "not-found");
        }
        try {
            serviceDeskService.getServiceDeskForProject(user, project);
        } catch (ServiceDeskServiceException ex) {
            throw new PortalSlaException(404, "not-service-desk");
        } catch (RuntimeException ex) {
            throw new PortalSlaException(404, "not-service-desk");
        }
        if (!permissionManager.hasPermission(ProjectPermissions.BROWSE_PROJECTS, project, user)
                && !isProjectAdmin(user, project)) {
            throw new PortalSlaException(403, "forbidden");
        }
        return project;
    }

    private Issue requireIssue(String issueKey) {
        String key = issueKey == null ? "" : issueKey.trim().toUpperCase(Locale.US);
        if (!ISSUE_KEY.matcher(key).matches()) {
            throw new PortalSlaException(404, "not-found");
        }
        Issue issue = issueManager.getIssueByCurrentKey(key);
        if (issue == null) {
            throw new PortalSlaException(404, "not-found");
        }
        return issue;
    }

    /**
     * Custom portal uses fixed slots (after-title / after-details / …), not stock JSM CSS selectors.
     * Keep one block, drop leftover stock-portal selector maps, leave zone as the designer chose.
     */
    private void lockPlacement(PortalSlaLayout layout) {
        if (layout == null) {
            return;
        }
        layout.selectors = new LinkedHashMap<String, List<String>>();
        if (layout.blocks == null) {
            return;
        }
        if (layout.blocks.size() > 1) {
            PortalSlaLayout.Block first = layout.blocks.get(0);
            layout.blocks = new ArrayList<PortalSlaLayout.Block>();
            if (first != null) {
                layout.blocks.add(first);
            }
        }
        for (int i = 0; i < layout.blocks.size(); i++) {
            PortalSlaLayout.Block block = layout.blocks.get(i);
            if (block == null) {
                continue;
            }
            block.customSelector = "";
            block.customPosition = "after";
        }
    }

    private PortalSlaLayout filterZone(PortalSlaLayout layout, String zone) {
        PortalSlaLayout copy = new PortalSlaLayout();
        copy.enabled = layout.enabled;
        copy.hoursPerDay = layout.hoursPerDay;
        copy.daysPerWeek = layout.daysPerWeek;
        copy.selectors = layout.selectors;
        copy.blocks = new ArrayList<PortalSlaLayout.Block>();
        for (int i = 0; i < layout.blocks.size(); i++) {
            PortalSlaLayout.Block block = layout.blocks.get(i);
            if (zone.equals(block.zone)) {
                copy.blocks.add(block);
            }
        }
        return copy;
    }

    private List<MetricView> loadMetrics(ApplicationUser user, Project project, Issue issue, PortalSlaLayout layout) {
        boolean wantsAll = false;
        boolean wantsVisible = false;
        Set<Integer> selected = new LinkedHashSet<Integer>();
        for (int i = 0; i < layout.blocks.size(); i++) {
            PortalSlaLayout.Block block = layout.blocks.get(i);
            if ("all".equals(block.metricMode)) {
                wantsAll = true;
            } else if ("selected".equals(block.metricMode)) {
                if (block.metricIds != null) {
                    selected.addAll(block.metricIds);
                }
            } else {
                wantsVisible = true;
            }
        }
        // Prefer privileged reads when we need "all"/selected, or when previewing
        // customer-visible flags (catalogue is often readable only with broader access).
        boolean privileged = wantsAll || wantsVisible || !selected.isEmpty();
        List<SlaInformation> secure = querySla(user, issue.getId(), false);
        List<SlaInformation> elevated = privileged ? querySla(user, issue.getId(), true) : secure;
        List<SlaInformation> source = elevated.isEmpty() ? secure : elevated;
        if (source.isEmpty()) {
            source = secure;
        }
        Set<Integer> secureIds = new HashSet<Integer>();
        for (int i = 0; i < secure.size(); i++) {
            Integer id = secure.get(i).getId();
            if (id != null) {
                secureIds.add(id);
            }
        }
        Map<Integer, Boolean> visibility = visibilityMap(user, project);
        boolean visibilityKnown = visibility != null;
        if (!visibilityKnown) {
            visibility = Collections.emptyMap();
        }
        boolean anyCustomerVisible = false;
        if (visibilityKnown) {
            for (Boolean flag : visibility.values()) {
                if (Boolean.TRUE.equals(flag)) {
                    anyCustomerVisible = true;
                    break;
                }
            }
        }

        List<MetricView> metrics = new ArrayList<MetricView>();
        Set<Integer> emitted = new HashSet<Integer>();
        for (Integer id : selected) {
            SlaInformation info = find(source, id);
            if (info == null) {
                info = find(secure, id);
            }
            MetricView view = info == null ? null : toView(user, info, visibilityKnown, visibility, secureIds, true);
            if (view != null && emitted.add(Integer.valueOf(view.id))) {
                metrics.add(view);
            }
        }
        for (int i = 0; i < source.size(); i++) {
            SlaInformation info = source.get(i);
            if (info.getId() == null || !emitted.add(info.getId())) {
                continue;
            }
            if (!include(info.getId(), wantsAll, wantsVisible, selected, visibilityKnown, visibility,
                    secureIds, anyCustomerVisible)) {
                continue;
            }
            boolean force = selected.contains(info.getId());
            MetricView view = toView(user, info, visibilityKnown, visibility, secureIds, force);
            if (view != null) {
                metrics.add(view);
            }
        }
        // Custom portal SLA is explicitly enabled. Agent UI shows SLAs even when
        // JSM "Display on customer portal" is off — do not leave the block empty then.
        if (metrics.isEmpty() && wantsVisible && !wantsAll && selected.isEmpty()) {
            List<SlaInformation> fallback = !secure.isEmpty() ? secure : source;
            emitted.clear();
            for (int i = 0; i < fallback.size(); i++) {
                SlaInformation info = fallback.get(i);
                if (info == null || info.getId() == null || !emitted.add(info.getId())) {
                    continue;
                }
                MetricView view = toView(user, info, false, Collections.<Integer, Boolean>emptyMap(),
                        secureIds, false);
                if (view != null) {
                    view.customerVisible = true;
                    metrics.add(view);
                }
            }
        }
        return metrics;
    }

    private boolean include(Integer id, boolean wantsAll, boolean wantsVisible, Set<Integer> selected,
                            boolean visibilityKnown, Map<Integer, Boolean> visibility, Set<Integer> secureIds,
                            boolean anyCustomerVisible) {
        if (wantsAll || selected.contains(id)) {
            return true;
        }
        if (!wantsVisible) {
            return false;
        }
        if (visibilityKnown && anyCustomerVisible) {
            return Boolean.TRUE.equals(visibility.get(id));
        }
        // No metric marked customer-visible in JSM — treat readable SLAs as visible
        // for the custom portal (same data the agent sidebar shows to this user).
        return secureIds.contains(id) || !visibilityKnown;
    }

    private MetricView toView(ApplicationUser user, SlaInformation info, boolean visibilityKnown,
                              Map<Integer, Boolean> visibility, Set<Integer> secureIds, boolean keepWithoutCycle) {
        SlaInformationOngoingCycle ongoing = null;
        Optional<SlaInformationOngoingCycle> ongoingOptional = info.getOngoingCycle();
        if (ongoingOptional != null && ongoingOptional.isPresent()) {
            ongoing = ongoingOptional.get();
        }
        List<SlaInformationCompletedCycle> completed = info.getCompletedCycles();
        if (completed == null) {
            completed = Collections.emptyList();
        }
        boolean hasCycle = ongoing != null || !completed.isEmpty();
        if (!hasCycle && !keepWithoutCycle) {
            return null;
        }

        SlaInformationCompletedCycle last = completed.isEmpty() ? null : completed.get(completed.size() - 1);
        MetricView view = new MetricView();
        view.id = info.getId() == null ? 0 : info.getId().intValue();
        view.name = info.getName() == null ? "SLA" : info.getName();
        if (visibilityKnown) {
            view.customerVisible = Boolean.TRUE.equals(visibility.get(info.getId()));
        } else {
            view.customerVisible = secureIds.contains(info.getId());
        }
        view.ongoing = ongoing != null;
        view.paused = ongoing != null && ongoing.getPaused();
        view.withinCalendarHours = ongoing == null || ongoing.getWithinCalendarHours();
        if (ongoing != null) {
            view.breached = ongoing.getBreached();
            view.remainingMs = nz(ongoing.getRemainingTime());
            view.elapsedMs = nz(ongoing.getElapsedTime());
            view.goalMs = nz(ongoing.getGoalDuration());
            view.startTimeMs = millis(ongoing.getStartTime());
            view.breachTimeMs = millis(optionalInstant(ongoing.getBreachTime()));
        } else if (last != null) {
            view.breached = last.getBreached();
            view.remainingMs = nz(last.getRemainingTime());
            view.elapsedMs = nz(last.getElapsedTime());
            view.goalMs = nz(last.getGoalDuration());
            view.startTimeMs = millis(last.getStartTime());
            view.stopTimeMs = millis(last.getStopTime());
        }
        view.jira = jiraTexts(user, view.remainingMs, view.elapsedMs, view.goalMs);
        view.cycles = cyclesOf(completed, ongoing);
        return view;
    }

    private List<CycleView> cyclesOf(List<SlaInformationCompletedCycle> completed, SlaInformationOngoingCycle ongoing) {
        int from = 0;
        if (completed.size() > 20) {
            from = completed.size() - 20;
        }
        List<CycleView> cycles = new ArrayList<CycleView>();
        for (int i = from; i < completed.size(); i++) {
            SlaInformationCompletedCycle cycle = completed.get(i);
            CycleView view = new CycleView();
            view.ongoing = false;
            view.breached = cycle.getBreached();
            view.paused = false;
            view.elapsedMs = nz(cycle.getElapsedTime());
            view.remainingMs = nz(cycle.getRemainingTime());
            view.goalMs = nz(cycle.getGoalDuration());
            view.startTimeMs = millis(cycle.getStartTime());
            view.stopTimeMs = millis(cycle.getStopTime());
            cycles.add(view);
        }
        if (ongoing != null) {
            CycleView view = new CycleView();
            view.ongoing = true;
            view.breached = ongoing.getBreached();
            view.paused = ongoing.getPaused();
            view.elapsedMs = nz(ongoing.getElapsedTime());
            view.remainingMs = nz(ongoing.getRemainingTime());
            view.goalMs = nz(ongoing.getGoalDuration());
            view.startTimeMs = millis(ongoing.getStartTime());
            view.breachTimeMs = millis(optionalInstant(ongoing.getBreachTime()));
            cycles.add(view);
        }
        return cycles;
    }

    private JiraTexts jiraTexts(ApplicationUser user, long remaining, long elapsed, long goal) {
        SlaInformationService.DurationFormatter formatter = null;
        if (slaInformationService != null) {
            try {
                formatter = slaInformationService.getDurationFormatter();
            } catch (RuntimeException ex) {
                formatter = null;
            }
        }
        JiraTexts texts = new JiraTexts();
        texts.remainingShort = jira(formatter, user, remaining, true);
        texts.remainingLong = jira(formatter, user, remaining, false);
        texts.elapsedShort = jira(formatter, user, elapsed, true);
        texts.elapsedLong = jira(formatter, user, elapsed, false);
        texts.goalShort = jira(formatter, user, goal, true);
        texts.goalLong = jira(formatter, user, goal, false);
        return texts;
    }

    private String jira(SlaInformationService.DurationFormatter formatter, ApplicationUser user, long millis, boolean shortForm) {
        if (formatter == null) {
            return "";
        }
        try {
            long magnitude = millis < 0L ? -millis : millis;
            String text = shortForm ? formatter.formatShort(user, magnitude) : formatter.format(user, magnitude);
            if (text == null) {
                return "";
            }
            if (millis < 0L && text.length() > 0 && text.charAt(0) != '-' && text.charAt(0) != '\u2212') {
                return "-" + text;
            }
            return text;
        } catch (RuntimeException ex) {
            log.debug("Jira SLA duration could not be formatted", ex);
            return "";
        }
    }

    private List<SlaInformation> querySla(ApplicationUser user, Long issueId, boolean override) {
        List<SlaInformation> all = new ArrayList<SlaInformation>();
        if (slaInformationService == null) {
            return all;
        }
        int start = 0;
        try {
            while (start < 100) {
                SlaInformationQuery.Builder builder = slaInformationService.newInfoQueryBuilder()
                        .issue(issueId)
                        .pagedRequest(SimplePagedRequest.paged(start, 50));
                if (override) {
                    builder.overrideSecurity();
                }
                PagedResponse<SlaInformation> page = slaInformationService.getInfo(user, builder.build());
                if (page == null || page.getResults() == null || page.getResults().isEmpty()) {
                    break;
                }
                all.addAll(page.getResults());
                if (!page.hasNextPage()) {
                    break;
                }
                int size = page.getResults().size();
                if (size <= 0) {
                    break;
                }
                start += size;
            }
        } catch (RuntimeException ex) {
            log.debug("SLA information is not available", ex);
        }
        return all;
    }

    private Map<Integer, Boolean> visibilityMap(ApplicationUser user, Project project) {
        if (serviceDeskService == null || timeMetricService == null) {
            return null;
        }
        try {
            ServiceDesk desk = serviceDeskService.getServiceDeskForProject(user, project);
            Collection<TimeMetric> metrics = timeMetricService.getTimeMetrics(user, desk);
            Map<Integer, Boolean> map = new HashMap<Integer, Boolean>();
            if (metrics != null) {
                for (TimeMetric metric : metrics) {
                    if (metric != null && metric.getId() != null) {
                        map.put(metric.getId(), Boolean.valueOf(metric.isCustomerVisible()));
                    }
                }
            }
            return map;
        } catch (RuntimeException ex) {
            log.debug("SLA metric catalogue is not available to this user", ex);
            return null;
        }
    }

    private List<CatalogMetric> catalog(ApplicationUser user, Project project) {
        if (serviceDeskService == null || timeMetricService == null) {
            return null;
        }
        try {
            ServiceDesk desk = serviceDeskService.getServiceDeskForProject(user, project);
            Collection<TimeMetric> metrics = timeMetricService.getTimeMetrics(user, desk);
            List<CatalogMetric> items = new ArrayList<CatalogMetric>();
            if (metrics == null) {
                return items;
            }
            for (TimeMetric metric : metrics) {
                if (metric == null || metric.getId() == null) {
                    continue;
                }
                CatalogMetric item = new CatalogMetric();
                item.id = metric.getId().intValue();
                item.name = metric.getName() == null ? ("SLA #" + metric.getId()) : metric.getName();
                item.customerVisible = metric.isCustomerVisible();
                items.add(item);
            }
            return items;
        } catch (RuntimeException ex) {
            log.warn("Cannot read SLA metrics for project {}", project.getKey());
            log.debug("SLA metric catalogue failed", ex);
            return null;
        }
    }

    private Issue requireIssueInProject(String issueKey, Project project) {
        if (issueKey == null || !ISSUE_KEY.matcher(issueKey.toUpperCase(Locale.US)).matches()) {
            throw new PortalSlaException(404, "not-found");
        }
        Issue issue = issueManager.getIssueByCurrentKey(issueKey.toUpperCase(Locale.US));
        if (issue == null || issue.getProjectId() == null
                || issue.getProjectId().longValue() != project.getId().longValue()) {
            throw new PortalSlaException(404, "not-found");
        }
        return issue;
    }

    private Project requireServiceProjectAdmin(ApplicationUser user, String projectKey) {
        if (user == null) {
            throw new PortalSlaException(401, "auth");
        }
        if (projectKey == null || !PROJECT_KEY.matcher(projectKey).matches()) {
            throw new PortalSlaException(404, "not-found");
        }
        Project project = projectManager.getProjectByCurrentKey(projectKey);
        if (project == null || project.getId() == null) {
            throw new PortalSlaException(404, "not-found");
        }
        if (!isProjectAdmin(user, project)) {
            throw new PortalSlaException(403, "forbidden");
        }
        requireSlaApis();
        try {
            serviceDeskService.getServiceDeskForProject(user, project);
        } catch (ServiceDeskServiceException ex) {
            throw new PortalSlaException(404, "not-service-desk");
        }
        return project;
    }

    private boolean isProjectAdmin(ApplicationUser user, Project project) {
        if (permissionManager.hasPermission(ProjectPermissions.ADMINISTER_PROJECTS, project, user)) {
            return true;
        }
        return globalPermissionManager.hasPermission(GlobalPermissionKey.ADMINISTER, user);
    }

    private StatusView statusOf(ApplicationUser user, Issue issue, CustomerRequest request) {
        StatusView status = new StatusView();
        status.name = "";
        status.category = "undefined";
        if (issue.getStatus() != null) {
            if (issue.getStatus().getName() != null) {
                status.name = issue.getStatus().getName();
            }
            if (issue.getStatus().getStatusCategory() != null && issue.getStatus().getStatusCategory().getKey() != null) {
                status.category = issue.getStatus().getStatusCategory().getKey();
            }
        }
        CustomerRequest resolved = request;
        if (resolved == null && customerRequestService != null) {
            try {
                resolved = customerRequestService.getCustomerRequest(user,
                        customerRequestService.newIssueQueryBuilder().issue(issue.getId().longValue()).build());
            } catch (RuntimeException ex) {
                log.debug("Customer request status is hidden for {}", issue.getKey());
            }
        }
        if (resolved != null && resolved.currentStatus() != null && resolved.currentStatus().status() != null) {
            status.name = resolved.currentStatus().status();
        }
        return status;
    }

    private Visible requireVisible(ApplicationUser user, String issueKey) {
        if (user == null) {
            throw new PortalSlaException(401, "auth");
        }
        if (issueKey == null || !ISSUE_KEY.matcher(issueKey.toUpperCase(Locale.US)).matches()) {
            throw new PortalSlaException(404, "not-found");
        }
        Issue issue = issueManager.getIssueByCurrentKey(issueKey.toUpperCase(Locale.US));
        if (issue == null || issue.getId() == null) {
            throw new PortalSlaException(404, "not-found");
        }
        requireSlaApis();
        try {
            CustomerRequest request = customerRequestService.getCustomerRequest(user,
                    customerRequestService.newIssueQueryBuilder().issue(issue.getId().longValue()).build());
            if (request == null) {
                throw new PortalSlaException(404, "not-found");
            }
            return new Visible(issue, request);
        } catch (ServiceDeskServiceException ex) {
            throw new PortalSlaException(404, "not-found");
        }
    }

    private int minRefresh(List<PortalSlaLayout.Block> blocks) {
        int refresh = 600;
        for (int i = 0; i < blocks.size(); i++) {
            Integer value = blocks.get(i).refreshSeconds;
            int seconds = value == null ? 60 : value.intValue();
            if (seconds < refresh) {
                refresh = seconds;
            }
        }
        if (refresh < 15) {
            return 15;
        }
        return refresh;
    }

    private int resolvedHours(PortalSlaLayout layout) {
        if (layout != null && layout.hoursPerDay != null && layout.hoursPerDay.intValue() > 0) {
            return layout.hoursPerDay.intValue();
        }
        return trackingHours();
    }

    private int resolvedDays(PortalSlaLayout layout) {
        if (layout != null && layout.daysPerWeek != null && layout.daysPerWeek.intValue() > 0) {
            return layout.daysPerWeek.intValue();
        }
        return trackingDays();
    }

    private int trackingHours() {
        return ranged(applicationProperties.getDefaultBackedString(APKeys.JIRA_TIMETRACKING_HOURS_PER_DAY), 8, 24);
    }

    private int trackingDays() {
        return ranged(applicationProperties.getDefaultBackedString(APKeys.JIRA_TIMETRACKING_DAYS_PER_WEEK), 5, 7);
    }

    private int ranged(String raw, int fallback, int max) {
        if (raw == null) {
            return fallback;
        }
        try {
            int value = Integer.parseInt(raw.trim());
            if (value < 1 || value > max) {
                return fallback;
            }
            return value;
        } catch (NumberFormatException ex) {
            return fallback;
        }
    }

    private String localeTag() {
        Locale locale = authenticationContext.getLocale();
        if (locale == null) {
            return "en";
        }
        return locale.toLanguageTag();
    }

    private static SlaInformation find(List<SlaInformation> infos, Integer id) {
        for (int i = 0; i < infos.size(); i++) {
            if (id.equals(infos.get(i).getId())) {
                return infos.get(i);
            }
        }
        return null;
    }

    private static long nz(Long value) {
        return value == null ? 0L : value.longValue();
    }

    private static Long millis(Instant instant) {
        if (instant == null) {
            return null;
        }
        return Long.valueOf(instant.toEpochMilli());
    }

    private static Instant optionalInstant(Optional<Instant> optional) {
        if (optional == null || !optional.isPresent()) {
            return null;
        }
        return optional.get();
    }

    private static final class Visible {
        final Issue issue;
        final CustomerRequest request;

        Visible(Issue issue, CustomerRequest request) {
            this.issue = issue;
            this.request = request;
        }
    }
}
