<script setup>
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();
</script>

<template>
  <main class="not-found">
    <p class="status">404</p>
    <h1>页面未找到</h1>
    <p class="path">无法匹配的路径：<code>{{ route.path }}</code></p>
    <el-button type="primary" @click="router.push('/')">返回首页</el-button>
    <el-button @click="router.push('/blog')">前往博客</el-button>
  </main>
</template>

<style scoped>
.not-found {
  padding: 12vh 20px;
  text-align: center;
  color: var(--el-text-color-primary);
}

.status {
  margin: 0;
  color: var(--el-color-primary);
  font-size: 64px;
  font-weight: 700;
}

h1 {
  margin: 8px 0;
  font-size: 26px;
}

.path {
  margin: 16px 0 28px;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}
</style>
