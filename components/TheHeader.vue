<template>
  <header class="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
    <div class="container mx-auto flex items-center justify-between px-4 py-5">
      <NuxtLink to="/" class="flex items-center gap-3">
        <span class="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-400/20 text-2xl font-bold text-emerald-300">
          N
        </span>
        <div>
          <p class="text-lg font-semibold text-slate-100">Nuxt Tailwind Boilerplate</p>
          <p class="text-xs uppercase tracking-wide text-slate-400">Nuxt 3 + Tailwind CSS</p>
        </div>
      </NuxtLink>
      <nav class="hidden items-center gap-6 text-sm font-medium text-slate-300 sm:flex">
        <NuxtLink to="https://nuxt.com/docs" target="_blank" class="transition hover:text-slate-50">Docs</NuxtLink>
        <NuxtLink to="https://github.com/nuxt" target="_blank" class="transition hover:text-slate-50">GitHub</NuxtLink>
      </nav>
    </div>
  </header>
</template>
