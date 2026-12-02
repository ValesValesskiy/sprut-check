export const Operations = {
  equals: 'equals',
  typeof: 'typeof',
  testInit: 'testInit',
  happendAction: 'happendAction',
  execEvent: 'execEvent',
  execActionWhenEvent: 'execActionWhenEvent',
  mustBe: 'mustBe',
  eventFasterThan: 'eventFasterThan',
  valueFasterThan: 'valueFasterThan',
  eventSlowerThan: 'eventSlowerThan',
  eventEarlierThan: 'eventEarlierThan',
  eventLaterThan: 'eventLaterThan',
  allEventsCheckpoint: 'allEventsCheckpoint',
  firstEventCheckpoint: 'firstEventCheckpoint',
  initValue: 'initValue',
  valueTest: 'valueTest',
  execValueTest: 'execValueTest',
  execTestProcess: 'execTestProcess',
} as const;

export const FailedReason = {
  initValueError: 'initValueError',
} as const;
