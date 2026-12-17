<template>
  <svg class="waves" viewBox="0 0 320 210" preserveAspectRatio="none" aria-hidden="true">
    <path v-for="n in 34" :key="n" :d="'M '+(10+n*4)+' 230 Q '+(160+n*4)+' '+(160+n*4)+' 195 '+(85+n*4)+' T 355 '+(-30+n*6)" stroke="white" :stroke-opacity="n===1 ? .9 : .36" fill="none"/>
  </svg>
</template>
