<script setup lang="ts">
const paths = {
  book:'M12 6Q7 3 3 5v14q4-2 9 1 5-3 9-1V5q-4-2-9 1v14',
  search:'M16 16l5 5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
  edit:'M13 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-8 M9 12l10-10 3 3-10 10-4 1z',
  chat:'M5 18l-2 4 6-3h7a6 6 0 0 0 6-6V9a6 6 0 0 0-6-6H8a6 6 0 0 0-6 6v4q0 3 3 5 M7 9h10M7 13h6',
  agent:'M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2 M12 7V3m-2 0h4M8 12v3m8-3v3',
  date:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
  exit:'M11 4H4v16h7M9 12h12m-5-5 5 5-5 5',
  down:'M6 9l6 6 6-6',
}
defineProps<{name:keyof typeof paths}>()
</script>
<template><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path :d="paths[name]"/></svg></template>
