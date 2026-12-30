<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'

import { useInspector } from '../../stores/inspector/index.ts'

/**
 * What the server says
 */
const inspector = useInspector()

/**
 * The parts the list shows
 */
const { passed, problems, report } = storeToRefs<typeof inspector>(inspector)
</script>

<template>
  <section class="problems" aria-labelledby="problems">
    <h2 id="problems">Problems</h2>
    <p v-if="problems.length === 0" class="fine">
      {{
        report === null
          ? 'Looking'
          : 'None right now. Errors, freezes, slow ticks and connections that fall behind show up here.'
      }}
    </p>
    <ul v-else>
      <li v-for="problem in problems" :key="problem.key">
        <button type="button" @click="inspector.visit(problem)">
          <span class="title">{{ problem.title }}</span>
          <span class="detail">{{ problem.detail }}</span>
          <ArrowRight :size="15" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <details v-if="passed.length > 0">
      <summary>
        Earlier <span class="number">{{ passed.length }}</span>
      </summary>
      <ul>
        <li v-for="{ problem, at } in passed" :key="problem.key">
          <button type="button" @click="inspector.goBack(at)">
            <span class="title">{{ problem.title }}</span>
            <span class="detail"
              >Last seen at {{ new Date(at).toLocaleTimeString('en-GB') }}</span
            >
            <ArrowRight :size="15" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </details>
  </section>
</template>

<style scoped>
.problems {
  border-bottom: 1px solid var(--line);
}

h2 {
  padding: 16px 24px 12px;
  font-size: 14px;
  font-weight: 600;
}

.fine {
  padding: 0 24px 18px;
  color: var(--muted);
}

li {
  border-top: 1px solid var(--line);
}

button {
  display: grid;
  width: 100%;
  align-items: center;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr) 16px;
  gap: 24px;
  padding: 12px 24px;
  text-align: left;
}

button:hover {
  background: var(--chip);
}

button:focus-visible {
  outline-offset: -2px;
}

.title {
  font-weight: 500;
}

.detail {
  color: var(--muted);
}

summary {
  padding: 10px 24px;
  border-top: 1px solid var(--line);
  color: var(--muted);
  cursor: pointer;
}

svg {
  color: var(--faint);
}

@media (max-width: 700px) {
  h2,
  .fine,
  button {
    padding-right: 16px;
    padding-left: 16px;
  }

  button {
    grid-template-columns: minmax(0, 1fr);
    gap: 2px;
  }

  svg {
    display: none;
  }
}
</style>
