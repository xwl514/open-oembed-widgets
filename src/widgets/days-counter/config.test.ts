import { describe, expect, test } from "vitest";
import {
    defaultEvents,
    eventDate,
    eventViews,
    MAX_EVENTS,
    parseDaysConfig,
    parseEvents,
} from "./config";

const now = new Date(2026, 11, 1, 12).getTime();
const sample = [
    { label: "出发", date: "2026-12-11", mode: "auto" },
    { label: "开始", date: "2026-11-21", mode: "since" },
    { label: "今天", date: "2026-12-01", mode: "auto" },
];

describe("Days Counter dates", () => {
    test("rejects rolled-over dates and accepts leap days at local midnight", () => {
        for (const date of [
            "2026-02-29",
            "2026-04-31",
            "2026-13-01",
            "0000-01-01",
            "tomorrow",
            "2026-1-1",
            "2026-01-01T12:00:00Z",
        ]) {
            expect(eventDate(date)).toBeNull();
        }
        expect(eventDate("2028-02-29")).toBe(new Date(2028, 1, 29).getTime());
        expect(new Date(eventDate("0099-01-01") ?? 0).getFullYear()).toBe(99);
    });

    test("shows future, past and today together, independent of current hour", () => {
        const config = parseDaysConfig(
            new URLSearchParams({ events: JSON.stringify(sample) }).toString(),
            now,
        );
        const views = eventViews(config, now);
        expect(
            views.map(({ days, direction }) => ({ days, direction })),
        ).toEqual([
            { days: "10", direction: "until" },
            { days: "10", direction: "since" },
            { days: "0", direction: "today" },
        ]);
        expect(
            eventViews(config, new Date(2026, 11, 2).getTime())[0]?.days,
        ).toBe("9");
        expect(views[2]?.caption).toBe("就是今天");
    });

    test("retains Day Counter's fixed-direction behavior and English captions", () => {
        const config = parseDaysConfig(
            new URLSearchParams({
                lang: "en",
                events: JSON.stringify([
                    { label: "Future", date: "2026-12-02", mode: "until" },
                    { label: "Past", date: "2026-11-30", mode: "since" },
                    { label: "Finished", date: "2026-11-20", mode: "until" },
                ]),
            }).toString(),
            now,
        );
        expect(
            eventViews(config, now).map((view) => [view.days, view.caption]),
        ).toEqual([
            ["1", "day until"],
            ["1", "day since"],
            ["0", "days until"],
        ]);
    });
});

describe("Days Counter URL config", () => {
    test("round trips Unicode and delimiter characters without splitting names", () => {
        const label = "生日 | 家人, 朋友 & <日子> + 🎂";
        const config = parseDaysConfig(
            new URLSearchParams({
                title: "我们的日子",
                events: JSON.stringify([{ label, date: "2027-01-01" }]),
            }).toString(),
            now,
        );
        expect(config.title).toBe("我们的日子");
        expect(config.events[0]?.label).toBe(label);
        expect(config.events[0]?.mode).toBe("auto");
    });

    test("only an absent parameter gets demo dates; explicit empty stays empty", () => {
        expect(parseEvents(null, now).events).toEqual(defaultEvents(now));
        expect(parseEvents("[]", now)).toEqual({ events: [], invalid: 0 });
        expect(parseEvents("broken", now)).toEqual({ events: [], invalid: 1 });
        expect(parseEvents('{"date":"2027-01-01"}', now).events).toEqual([]);
    });

    test("isolates invalid entries, caps lists and sanitizes typed fields", () => {
        const parsed = parseEvents(
            JSON.stringify([
                null,
                { date: "2026-02-30" },
                { date: "2026-12-01", label: 123, mode: "invalid" },
                ...Array.from({ length: 12 }, () => ({
                    date: "2027-01-01",
                    label: "x".repeat(100),
                })),
            ]),
        );
        expect(parsed.invalid).toBe(5);
        expect(parsed.events).toHaveLength(MAX_EVENTS - 2);
        expect(parsed.events[0]).toEqual({
            date: "2026-12-01",
            label: "2026-12-01",
            mode: "auto",
        });
        expect(parsed.events[1]?.label).toHaveLength(80);
        expect(parseEvents("x".repeat(16_001)).events).toEqual([]);
    });
});
