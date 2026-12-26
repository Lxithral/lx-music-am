import { createRouter, createWebHashHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: () => import('./views/Home.vue') },
    { path: '/search', component: () => import('./views/Search.vue') },
    { path: '/browse', component: () => import('./views/Browse.vue') },
    { path: '/discover', component: () => import('./views/Discover.vue') },
    { path: '/charts', component: () => import('./views/Charts.vue') },
    { path: '/artist/:source/:id?', component: () => import('./views/Artist.vue'), props: r => ({ source: r.params.source, id: r.params.id ?? '' }) },
    { path: '/album/:source/:id?', component: () => import('./views/Album.vue'), props: r => ({ source: r.params.source, id: r.params.id ?? '' }) },
    { path: '/chart/:source/:bangid', component: () => import('./views/Detail.vue'), props: r => ({ kind: 'chart', ...r.params }) },
    { path: '/playlist/:source/:id', component: () => import('./views/Detail.vue'), props: r => ({ kind: 'playlist', ...r.params }) },
    { path: '/library/liked', component: () => import('./views/Detail.vue'), props: { kind: 'liked' } },
    { path: '/library/recent', component: () => import('./views/Detail.vue'), props: { kind: 'recent' } },
    { path: '/library/stats', component: () => import('./views/Stats.vue') },
    { path: '/library/local', component: () => import('./views/Local.vue') },
    { path: '/library/downloads', component: () => import('./views/Downloads.vue') },
    { path: '/library/bili', component: () => import('./views/Bili.vue') },
    { path: '/library/list/:id', component: () => import('./views/Detail.vue'), props: r => ({ kind: 'list', ...r.params }) },
    { path: '/settings', component: () => import('./views/Settings.vue') },
    { path: '/:p(.*)*', redirect: '/' },
  ],
})
