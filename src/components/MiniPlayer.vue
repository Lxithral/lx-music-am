<script setup lang="ts">
import { computed, ref } from 'vue'
import { current, next, player, prev, seek, toggle } from '../stores/player'
import { settings } from '../stores/settings'
import { ui } from '../stores/ui'
import { fmtTime } from '../lib/format'
import Cover from './Cover.vue'
import Icon from './Icon.vue'

const visible = computed(() => settings.miniPlayer && !!current.value)
const scrub = ref<number | null>(null)
const t = computed(() => scrub.value ?? player.time)
function close() {
  settings.miniPlayer = false
}
</script>

<template>
  <Teleport to="body">
    <div v-if="visible" class="mini">
      <Cover class="m-art" :src="player.cover || current?.meta.picUrl" :source="current?.source" :px="96" :radius="6" />
      <div class="m-info">
        <div class="m-title ellipsis">{{ current?.name }}</div>
        <div class="m-sub ellipsis">{{ current?.singer }}</div>
        <div class="m-prog">
          <span>{{ fmtTime(t) }}</span>
          <input
            class="range"
            type="range"
            min="0"
            :max="player.duration || 1"
            step="0.1"
            :value="t"
            @input="e => (scrub = Number((e.target as HTMLInputElement).value))"
            @change="e => { seek(Number((e.target as HTMLInputElement).value)); scrub = null }"
          />
          <span>-{{ fmtTime(Math.max(0, player.duration - t)) }}</span>
        </div>
      </div>
      <div class="m-ctrls">
        <button @click="prev()"><Icon name="prev" :size="16" /></button>
        <button class="play" @click="toggle"><Icon :name="player.playing ? 'pause' : 'play'" :size="18" /></button>
        <button @click="next()"><Icon name="next" :size="16" /></button>
      </div>
      <button class="m-close" title="关闭迷你播放器" @click="close"><Icon name="x" :size="12" /></button>
    </div>
  </Teleport>
</template>

<style scoped>
.mini {
  position: fixed;
  right: 14px;
  bottom: 14px;
  z-index: 60;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 330px;
  padding: 10px 12px;
  border-radius: 14px;
  background: var(--bg-elev);
  box-shadow: var(--shadow-pop);
}
.m-art {
  width: 44px;
  flex: none;
}
.m-info {
  flex: 1;
  min-width: 0;
}
.m-title {
  font-size: 13px;
  font-weight: 600;
}
.m-sub {
  font-size: 12px;
  color: var(--text-2);
  margin-top: 2px;
}
.m-prog {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  font-size: 11px;
  color: var(--text-3);
}
.range {
  flex: 1;
  accent-color: var(--accent);
}
.m-ctrls {
  display: flex;
  align-items: center;
  gap: 4px;
}
.m-ctrls button {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  color: var(--text-2);
}
.m-ctrls button:hover {
  background: var(--fill);
  color: var(--text);
}
.m-ctrls .play {
  width: 34px;
  height: 34px;
  background: var(--accent);
  color: #fff;
}
.m-close {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  color: var(--text-3);
}
.m-close:hover {
  background: var(--fill);
  color: var(--text);
}
</style>
