package ru.saael.dynamicfields.field;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Puts the plugin's question fields on an issue screen into the same order as the form.
 * Other fields stay where they are, and the question fields gather at the first question's place.
 */
public final class ScreenOrder {

    private ScreenOrder() {
    }

    public static List<String> arrange(List<String> current, List<String> questions) {
        List<String> layout = current == null ? new ArrayList<String>() : current;
        List<String> wantedOrder = questions == null ? new ArrayList<String>() : questions;
        Set<String> ours = new HashSet<String>();
        for (int i = 0; i < wantedOrder.size(); i++) {
            if (wantedOrder.get(i) != null) {
                ours.add(wantedOrder.get(i));
            }
        }
        int first = -1;
        List<String> present = new ArrayList<String>();
        for (int i = 0; i < layout.size(); i++) {
            String id = layout.get(i);
            if (id != null && ours.contains(id)) {
                if (first < 0) {
                    first = i;
                }
                present.add(id);
            }
        }
        List<String> wanted = new ArrayList<String>();
        for (int i = 0; i < wantedOrder.size(); i++) {
            String id = wantedOrder.get(i);
            if (id != null && present.contains(id) && !wanted.contains(id)) {
                wanted.add(id);
            }
        }
        if (first < 0) {
            return new ArrayList<String>(layout);
        }
        List<String> next = new ArrayList<String>();
        for (int i = 0; i < first; i++) {
            next.add(layout.get(i));
        }
        next.addAll(wanted);
        for (int i = first; i < layout.size(); i++) {
            String id = layout.get(i);
            if (id == null || !ours.contains(id)) {
                next.add(id);
            }
        }
        return next;
    }

    /**
     * Moves {@code questions} to sit immediately after {@code hostId}.
     * Fields that are not in {@code questions} keep their order.
     * When the host is not on this list, the questions are left out of it.
     */
    public static List<String> afterHost(List<String> current, String hostId, List<String> questions) {
        List<String> layout = current == null ? new ArrayList<String>() : current;
        List<String> moving = new ArrayList<String>();
        if (questions != null) {
            for (int i = 0; i < questions.size(); i++) {
                String id = questions.get(i);
                if (id == null || id.trim().isEmpty() || id.equals(hostId) || moving.contains(id)) {
                    continue;
                }
                moving.add(id);
            }
        }
        List<String> rest = new ArrayList<String>();
        for (int i = 0; i < layout.size(); i++) {
            String id = layout.get(i);
            if (id != null && moving.contains(id)) {
                continue;
            }
            rest.add(id);
        }
        if (hostId == null || hostId.trim().isEmpty()) {
            return rest;
        }
        int hostAt = -1;
        for (int i = 0; i < rest.size(); i++) {
            if (hostId.equals(rest.get(i))) {
                hostAt = i;
                break;
            }
        }
        if (hostAt < 0) {
            return rest;
        }
        List<String> next = new ArrayList<String>();
        for (int i = 0; i <= hostAt; i++) {
            next.add(rest.get(i));
        }
        next.addAll(moving);
        for (int i = hostAt + 1; i < rest.size(); i++) {
            next.add(rest.get(i));
        }
        return next;
    }

    /**
     * A question stays on a screen only when its main field is already on that same screen.
     */
    public static boolean onHostScreen(Long screenId, Set<Long> hostScreenIds) {
        return screenId != null && hostScreenIds != null && hostScreenIds.contains(screenId);
    }

    /**
     * Keeps a field when this block's screen holds it, or when another block that uses
     * the same existing field is on that screen.
     */
    public static boolean onAnyHost(Long screenId, Set<Long> hostScreenIds, Set<Long> sharedScreenIds) {
        return onHostScreen(screenId, hostScreenIds) || onHostScreen(screenId, sharedScreenIds);
    }
}
