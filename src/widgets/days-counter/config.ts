import {
    type CounterMode,
    counterView,
    type Direction,
} from "../counter/counter";

export const MAX_EVENTS = 12;

export interface DayEvent {
    label: string;
    date: string;
    mode: CounterMode;
}

export interface DaysConfig {
    title: string;
    lang: "zh" | "en";
    events: DayEvent[];
    invalid: number;
}

export interface DayEventView extends DayEvent {
    days: string;
    direction: Direction;
    caption: string;
    displayDate: string;
}

export function localDate(date: Date): string {
    return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Strict calendar dates; never silently roll February 30 into March. */
export function eventDate(value: string): number | null {
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!parts) return null;
    const year = Number(parts[1]);
    const month = Number(parts[2]);
    const day = Number(parts[3]);
    if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
    const date = new Date(0);
    date.setFullYear(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return date.getFullYear() === year &&
        date.getMonth() === month - 1 &&
        date.getDate() === day
        ? date.getTime()
        : null;
}

export function defaultEvents(nowMs = Date.now()): DayEvent[] {
    const now = new Date(nowMs);
    const next = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 30,
    );
    return [
        {
            label: "新的一年",
            date: localDate(new Date(now.getFullYear() + 1, 0, 1)),
            mode: "auto",
        },
        {
            label: "今年的旅程",
            date: localDate(new Date(now.getFullYear(), 0, 1)),
            mode: "auto",
        },
        { label: "下一次出发", date: localDate(next), mode: "auto" },
    ];
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** JSON preserves names containing commas, pipes, Unicode and URL characters. */
export function parseEvents(
    raw: string | null,
    nowMs = Date.now(),
): { events: DayEvent[]; invalid: number } {
    if (raw === null) return { events: defaultEvents(nowMs), invalid: 0 };
    if (raw.length > 16_000) return { events: [], invalid: 1 };
    let value: unknown;
    try {
        value = JSON.parse(raw);
    } catch {
        return { events: [], invalid: 1 };
    }
    if (!Array.isArray(value)) return { events: [], invalid: 1 };
    const events: DayEvent[] = [];
    let invalid = Math.max(0, value.length - MAX_EVENTS);
    for (const item of value.slice(0, MAX_EVENTS)) {
        if (
            !isRecord(item) ||
            typeof item.date !== "string" ||
            eventDate(item.date) === null
        ) {
            invalid++;
            continue;
        }
        events.push({
            date: item.date,
            label:
                typeof item.label === "string"
                    ? item.label.trim().slice(0, 80) || item.date
                    : item.date,
            mode:
                item.mode === "since" || item.mode === "until"
                    ? item.mode
                    : "auto",
        });
    }
    return { events, invalid };
}

export function parseDaysConfig(
    search: string,
    nowMs = Date.now(),
): DaysConfig {
    const params = new URLSearchParams(search);
    const lang = params.get("lang") === "en" ? "en" : "zh";
    return {
        title:
            params.get("title")?.trim().slice(0, 80) ||
            (lang === "zh" ? "值得记住的日子" : "Days to remember"),
        lang,
        ...parseEvents(params.get("events"), nowMs),
    };
}

export function eventViews(config: DaysConfig, nowMs: number): DayEventView[] {
    const locale = config.lang === "zh" ? "zh-CN" : "en-US";
    return config.events.flatMap((event) => {
        const target = eventDate(event.date);
        if (target === null) return [];
        const view = counterView(
            { target, label: event.label, mode: event.mode },
            nowMs,
        );
        const caption =
            config.lang === "en"
                ? view.caption
                : view.direction === "today"
                  ? "就是今天"
                  : view.direction === "until"
                    ? "天后到来"
                    : "天已走过";
        return [
            {
                ...event,
                days: new Intl.NumberFormat(locale).format(view.days),
                direction: view.direction,
                caption,
                displayDate: new Intl.DateTimeFormat(locale, {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                }).format(target),
            },
        ];
    });
}
