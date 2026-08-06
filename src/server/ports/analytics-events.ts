import type { AnalyticsEvent, AnalyticsEventName } from "@/domain/entities";

export interface AnalyticsEventRepository {
  appendAnalyticsEvent(event: AnalyticsEvent): Promise<AnalyticsEvent>;
  listAnalyticsEvents(options?: {
    actorId?: string;
    organizationId?: string;
    name?: AnalyticsEventName;
  }): Promise<AnalyticsEvent[]>;
}
