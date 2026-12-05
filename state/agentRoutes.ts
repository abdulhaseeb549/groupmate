import type { AgentChange, PlanResult } from './studyAgent';

/**
 * The study agent's screens, opened over the tabs with
 * `useNavigation().openAgent(route)` (state/NavigationProvider) and drawn by
 * components/agent/AgentScreens. A stack, so Ask → exam → back lands in Ask.
 */
export type AgentRoute =
  /** AAsk: the ask box. */
  | { name: 'ask' }
  /** AExamAdd: a new exam, or `examId` to change one. `draft` = made in this flow and not planned yet: closing deletes it. */
  | { name: 'examAdd'; examId?: string; draft?: boolean }
  /** AExamPlan: a plan the agent made. `draft` = the exam was made by AExamAdd and is thrown away on close. */
  | { name: 'examPlan'; plan: PlanResult; draftExamId?: string }
  /** AExam: one exam's page. */
  | { name: 'exam'; examId: string }
  /** AChange: a change as a sheet over whatever is open. */
  | { name: 'change'; change: AgentChange };
