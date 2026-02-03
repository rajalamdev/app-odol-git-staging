<script setup>
// Redirect to dashboard
navigateTo('/dashboard')
</script>

<template>
  <div class="h-screen w-screen flex items-center justify-center bg-[#0a1628]">
    <div class="text-center">
      <div class="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-cyan-400 mx-auto mb-4"></div>
      <p class="text-cyan-400 text-sm">Loading Dashboard...</p>
    </div>
  </div>
</template>
