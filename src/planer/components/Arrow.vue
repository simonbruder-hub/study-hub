<script setup lang="ts">
/**
 * Schlichter Linienpfeil. Der Lateinisch-Schnitt von Inter enthält kein «→»,
 * deshalb als SVG in Strichstärke der Schrift. Stile: .arrow in base.css.
 */
withDefaults(defineProps<{ dir?: "right" | "left" | "up" | "down" | "out" }>(), { dir: "right" });
</script>

<template>
  <svg :class="['arrow', `arrow-${dir}`]" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path v-if="dir === 'out'" d="M4.5 11.5l7-7M6 4.5h5.5V10" />
    <path v-else d="M2.5 8h10.5M9 4l4 4-4 4" />
  </svg>
</template>
