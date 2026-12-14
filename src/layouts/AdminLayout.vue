<script setup lang="ts">
import { RouterLink, RouterView, useRouter } from 'vue-router'
import { NButton, NIcon, NLayout, NLayoutContent, NLayoutHeader } from 'naive-ui'
import { LogOutOutline, ShieldCheckmarkOutline } from '@vicons/ionicons5'
import { useAdminStore } from '@/stores/admin'
import logoUrl from '@/assets/mytillo-white.svg'

const admin = useAdminStore()
const router = useRouter()

async function logout(): Promise<void> {
  await admin.logout()
  await router.push({ name: 'admin-login' })
}
</script>

<template>
  <NLayout style="min-height: 100vh">
    <NLayoutHeader inverted class="admin-bar">
      <img :src="logoUrl" alt="mytillo" class="admin-bar__logo" />
      <NIcon :component="ShieldCheckmarkOutline" size="20" />
      <strong>Platform admin</strong>
      <nav class="admin-bar__nav">
        <RouterLink :to="{ name: 'admin-tenants' }" exact-active-class="is-active">Tenants</RouterLink>
        <RouterLink :to="{ name: 'admin-quote-requests' }" active-class="is-active"
          >Quote requests</RouterLink
        >
      </nav>
      <span class="admin-bar__email">{{ admin.email }}</span>
      <NButton size="small" ghost color="#ffffff" @click="logout">
        <template #icon><NIcon :component="LogOutOutline" /></template>
        Sign out
      </NButton>
    </NLayoutHeader>
    <NLayoutContent content-style="padding: 24px; max-width: 1400px;">
      <RouterView />
    </NLayoutContent>
  </NLayout>
</template>

<style scoped>
.admin-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 56px;
  padding: 0 20px;
  color: #fff;
}
.admin-bar__logo {
  height: 32px;
}
.admin-bar__nav {
  display: flex;
  flex: 1;
  gap: 4px;
  margin-left: 12px;
}
.admin-bar__nav a {
  padding: 6px 10px;
  border-radius: 6px;
  color: #fff;
  opacity: 0.75;
  text-decoration: none;
  font-size: 14px;
}
.admin-bar__nav a:hover,
.admin-bar__nav a.is-active {
  opacity: 1;
  background: rgb(255 255 255 / 12%);
}
.admin-bar__email {
  opacity: 0.75;
  font-size: 13px;
}
@media (max-width: 600px) {
  .admin-bar__email {
    display: none;
  }
}
</style>
