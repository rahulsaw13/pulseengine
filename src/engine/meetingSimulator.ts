export interface MeetingCue {
  speaker: string;
  text: string;
  /** Delay in ms before emitting this cue after the previous cue */
  delayMs: number;
}

/**
 * Realistic multi-turn product/engineering meeting that changes mid-meeting:
 * - normal chatter (recorded silently into rolling context)
 * - "Pulse, ..." wake-word commands that trigger live notes, a chart, a diagram,
 *   and then UPDATE the diagram and chart in place as requirements change!
 */
export const SAMPLE_LIVE_MEETING: MeetingCue[] = [
  {
    speaker: 'Rahul',
    text: 'Alright everyone, thanks for joining. Goal today is locking the v1 checkout flow and Q2 growth targets.',
    delayMs: 800,
  },
  {
    speaker: 'Priya',
    text: 'We agreed to launch the private beta on February 10. Backend team owns payment webhooks by Friday.',
    delayMs: 2200,
  },
  {
    speaker: 'Arjun',
    text: 'Open question: should we support UPI and cards on day one, or cards only for beta?',
    delayMs: 2200,
  },
  {
    speaker: 'Rahul',
    text: 'Pulse, take structured meeting notes on what we just discussed.',
    delayMs: 2400,
  },
  {
    speaker: 'Priya',
    text: 'For checkout, the flow starts at Browse, then Cart, then Login or Guest, then Payment, and finally Order Confirmed.',
    delayMs: 6500,
  },
  {
    speaker: 'Rahul',
    text: 'Pulse, create a flowchart diagram for that checkout flow.',
    delayMs: 2400,
  },
  {
    speaker: 'Arjun',
    text: 'Wait—finance just flagged chargebacks. We need to add a Fraud Check step right between Login or Guest and Payment, and if it fails go to Manual Review.',
    delayMs: 7500,
  },
  {
    speaker: 'Rahul',
    text: 'Good catch. Pulse, update the checkout flow diagram to add that Fraud Check step and Manual Review branch.',
    delayMs: 2400,
  },
  {
    speaker: 'Priya',
    text: 'Here are the latest monthly active user numbers: Jan 1400, Feb 2100, Mar 2850, Apr 3600, May 4100.',
    delayMs: 7500,
  },
  {
    speaker: 'Rahul',
    text: 'Pulse, create a bar chart for those monthly active user numbers.',
    delayMs: 2400,
  },
  {
    speaker: 'Arjun',
    text: 'Actually, marketing updated May projection—it is now 5200 instead of 4100.',
    delayMs: 6500,
  },
  {
    speaker: 'Rahul',
    text: 'Pulse, update the monthly active users chart to change May to 5200.',
    delayMs: 2400,
  },
];
