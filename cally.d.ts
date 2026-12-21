import type { ReactNode, RefObject } from "react";

interface CallyBaseProps {
  children?: ReactNode;
  class?: string;
  className?: string;
  ref?: RefObject<HTMLElement | null>;
}

interface CalendarDateProps extends CallyBaseProps {
  value?: string;
  min?: string;
  max?: string;
  locale?: string;
  firstDayOfWeek?: number;
}

interface CalendarMonthProps extends CallyBaseProps {
  offset?: number;
}

interface CalendarRangeProps extends CallyBaseProps {
  value?: string;
  months?: number;
  min?: string;
  max?: string;
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "calendar-date": CalendarDateProps;
      "calendar-month": CalendarMonthProps;
      "calendar-range": CalendarRangeProps;
    }
  }
}
