<script lang="ts" setup>
/**
 * A line under a row that shows its share
 */
type MeterProps = {
  /**
   * How long it is, up to 1
   */
  readonly share: number
}

/**
 * Settings from the parent
 */
const props = defineProps<MeterProps>()
</script>

<template>
  <span class="meter" aria-hidden="true">
    <span :style="{ width: `${Math.min(1, props.share) * 100}%` }"></span>
  </span>
</template>

<style scoped>
.meter {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 1px;
  background: var(--line);
}

.meter span {
  display: block;
  height: 1px;
  background: var(--fg);
  transition: width 0.4s;
}

@media (prefers-reduced-motion: reduce) {
  .meter span {
    transition: none;
  }
}
</style>
