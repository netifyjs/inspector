import type {
  InspectedProcess,
  ProcessReport,
  ProcessRequest,
} from '../report/index.ts'

/**
 * What a process tells the inspector
 */
export type AgentMessage =
  | {
      /**
       * Asks to be let in
       */
      readonly type: 'join'

      /**
       * Which messages it speaks
       */
      readonly version: number

      /**
       * What it is
       */
      readonly process: InspectedProcess
    }
  | {
      /**
       * Says what it is now
       */
      readonly type: 'process'

      /**
       * What it is
       */
      readonly process: InspectedProcess
    }
  | {
      /**
       * Answers an open page
       */
      readonly type: 'report'

      /**
       * Number of the page
       */
      readonly visit: number

      /**
       * What it has to say
       */
      readonly report: ProcessReport
    }

/**
 * What the inspector tells a process
 */
export type HubMessage =
  | {
      /**
       * Lets the process in
       */
      readonly type: 'welcome'
    }
  | {
      /**
       * Asks for something to show
       */
      readonly type: 'ask'

      /**
       * Number of the page
       */
      readonly visit: number

      /**
       * What it wants
       */
      readonly request: ProcessRequest
    }
  | {
      /**
       * Says a page closed
       */
      readonly type: 'leave'

      /**
       * Number of the page
       */
      readonly visit: number
    }
