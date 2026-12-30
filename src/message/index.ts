import type {
  InspectedProcess,
  ProcessNews,
  ProcessProfile,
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
       * Answers open pages
       */
      readonly type: 'report'

      /**
       * Numbers of the pages it's for
       */
      readonly visits: readonly number[]

      /**
       * What it has to say
       */
      readonly report: ProcessReport
    }
  | {
      /**
       * Which message it is
       */
      readonly type: 'news'

      /**
       * What happened in the last second
       */
      readonly news: ProcessNews
    }
  | {
      /**
       * Which message it is
       */
      readonly type: 'words'

      /**
       * Number of the process that crashed
       */
      readonly pid: number

      /**
       * Number of the thread, or 0
       */
      readonly thread: number

      /**
       * What it said last
       */
      readonly news: ProcessNews
    }
  | {
      /**
       * Which message it is
       */
      readonly type: 'profile'

      /**
       * Number of the page that asked
       */
      readonly visit: number

      /**
       * The recording
       */
      readonly profile: ProcessProfile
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
  | {
      /**
       * Which message it is
       */
      readonly type: 'record'

      /**
       * Number of the page
       */
      readonly visit: number

      /**
       * How long to record for
       */
      readonly seconds: number
    }
