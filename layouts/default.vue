<template>
  <div class="flex min-h-screen flex-col">
    <TheHeader />
    <main class="container mx-auto flex-1 px-4 py-10">
      <slot />
    </main>
    <footer class="border-t border-slate-800 bg-slate-900/80">
      <div class="container mx-auto flex flex-col items-center gap-2 px-4 py-6 text-center text-sm text-slate-400 sm:flex-row sm:justify-between sm:text-left">
        <span>Nuxt + Tailwind Boilerplate</span>
        <span class="flex items-center gap-2">
          <NuxtLink class="transition hover:text-slate-200" to="https://nuxt.com" target="_blank">Nuxt Docs</NuxtLink>
          <span aria-hidden="true">•</span>
          <NuxtLink class="transition hover:text-slate-200" to="https://tailwindcss.com/docs" target="_blank">Tailwind Docs</NuxtLink>
        </span>
      </div>
    </footer>
  </div>
</template>
