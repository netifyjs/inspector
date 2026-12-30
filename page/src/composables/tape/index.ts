import { type Ref, ref, shallowRef, watch } from 'vue'

import { Tape } from '../../utils/tape/index.ts'

/**
 * Most things kept
 */
const MOST = 2000

/**
 * Everything that went by since it started listening
 */
export type TapeRecord<T> = {
  /**
   * What went by, newest first
   */
  readonly entries: Readonly<Ref<readonly T[]>>

  /**
   * Whether more went by than it could keep up with
   */
  readonly isTorn: Readonly<Ref<boolean>>
}

/**
 * Keeps what goes by, as the server only remembers the last few
 * @param source the last few, newest first
 * @param owner what they belong to
 * @param isSame whether two of them are the same one
 */
export const useTape = <T>(
  source: () => readonly T[],
  owner: () => string,
  isSame: (left: T, right: T) => boolean,
): TapeRecord<T> => {
  const entries = shallowRef<readonly T[]>([])
  const isTorn = ref<boolean>(false)
  let before: readonly T[] = []

  watch(
    [owner, source] as const,
    ([whose, after], [whoseBefore]): void => {
      if (whose !== whoseBefore) {
        entries.value = []
        isTorn.value = false
        before = []
      }

      const count = Tape.fresh<T>(before, after, isSame)
      if (before.length > 0 && count > 0 && count === after.length) {
        isTorn.value = true
      }

      entries.value = [...after.slice(0, count), ...entries.value].slice(
        0,
        MOST,
      )

      if (after.length > 0) before = after
    },
    { immediate: true },
  )

  return { entries, isTorn }
}
