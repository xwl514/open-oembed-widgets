import Alpine from "alpinejs";
import "../../lib/fit";
import { alignedInterval } from "../../lib/interval";
import { applyThemeFromQuery } from "../../lib/theme";
import {
    type DayEventView,
    type DaysConfig,
    eventViews,
    parseDaysConfig,
} from "./config";

applyThemeFromQuery();
const config = parseDaysConfig(window.location.search);
document.documentElement.lang = config.lang === "zh" ? "zh-CN" : "en";

interface DaysCounter {
    config: DaysConfig;
    now: number;
    stop: (() => void) | null;
    refresh: (() => void) | null;
    init(): void;
    destroy(): void;
    readonly events: DayEventView[];
    readonly today: string;
}

Alpine.data(
    "daysCounter",
    (): DaysCounter => ({
        config,
        now: Date.now(),
        stop: null,
        refresh: null,
        init() {
            this.refresh = () => {
                this.now = Date.now();
            };
            this.stop = alignedInterval(60_000, this.refresh);
            document.addEventListener("visibilitychange", this.refresh);
        },
        destroy() {
            this.stop?.();
            if (this.refresh)
                document.removeEventListener("visibilitychange", this.refresh);
        },
        get events() {
            return eventViews(this.config, this.now);
        },
        get today() {
            return new Intl.DateTimeFormat(
                this.config.lang === "zh" ? "zh-CN" : "en-US",
                { month: "long", day: "numeric", weekday: "short" },
            ).format(this.now);
        },
    }),
);

Alpine.start();
