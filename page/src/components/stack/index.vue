<script lang="ts" setup>
import { computed } from 'vue'

/**
 * What the stack shows
 */
type StackProps = {
  /**
   * Its lines
   */
  readonly text: string
}

/**
 * Parts of a path that belong to someone else
 */
const OTHERS: readonly string[] = [
  'node_modules/',
  '../',
  'node:',
  'internal:',
  '<',
  'native',
]

const props = defineProps<StackProps>()

/**
 * Each line, and whether it's the server's own code
 */
const lines = computed<readonly (readonly [text: string, isOwn: boolean])[]>(
  () =>
    props.text
      .split('\n')
      .map((line: string): readonly [string, boolean] => [
        line,
        /:\d+:\d+\)?$/.test(line) &&
          !OTHERS.some((part: string): boolean => line.includes(part)),
      ]),
)
</script>

<template>
  <ol>
    <li
      v-for="([line, isOwn], index) in lines"
      :key="index"
      :class="{ own: isOwn }"
    >
      {{ line }}
    </li>
  </ol>
</template>

<style scoped>
ol {
  padding: 12px 24px;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  margin: 0;
  color: var(--faint);
  font: 12px/19px var(--mono);
  list-style: none;
  overflow-wrap: anywhere;
}

.own {
  color: var(--fg);
}
</style>
