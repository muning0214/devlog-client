<script setup>
import { useSiteSettings } from '@/composables/useSiteSettings'
import SiteSidebar from '@/components/SiteSidebar.vue'
import MarkdownView from '@/components/MarkdownView.vue'
const { site } = useSiteSettings()
</script>
<template>
  <div class="journal-grid">
    <SiteSidebar />
    <section class="paper content-paper about-paper">
      <span class="eyebrow">HELLO, NICE TO MEET YOU</span>
      <h2>在这里，认识 {{ site.author_name }}<span class="heading-dot">.</span></h2>
      <p class="about-intro">{{ site.author_bio }}</p>
      <MarkdownView :markdown="site.about_md" />
      <div class="about-sign">{{ site.author_name }}<small>感谢你，读到这里。</small></div>
    </section>
  </div>
</template>
