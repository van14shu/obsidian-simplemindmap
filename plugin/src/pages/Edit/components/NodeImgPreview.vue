<template>
  <viewer :images="images">
    <img v-for="src in images" :key="src" :src="src" />
  </viewer>
</template>

<script>
import { isNormalUrl } from '@/utils'

export default {
  props: {
    mindMap: {
      type: Object,
      default() {
        return null
      }
    }
  },
  data() {
    return {
      images: []
    }
  },
  mounted() {
    this.mindMap.on('node_img_dblclick', this.onNodeTmgDblclick)
  },
  beforeDestroy() {
    this.mindMap.off('node_img_dblclick', this.onNodeTmgDblclick)
  },
  methods: {
    onNodeTmgDblclick(node, e) {
      e.stopPropagation()
      e.preventDefault()
      const mindMap = node?.mindMap
      const imgMap = mindMap?.renderer?.renderTree?.data?.imgMap || {}
      const image = node?.getData?.('image')
      let url = imgMap[image] || image
      if (!url || url === 'none') return
      if (!isNormalUrl(url) && this.$root?.$obsidianAPI?.getResourcePath) {
        url = this.$root.$obsidianAPI.getResourcePath(url) || url
      }
      this.images = [url]
      this.$viewerApi({
        images: this.images,
        options: {
          navbar: false,
          toolbar: {
            zoomIn: true,
            zoomOut: true,
            oneToOne: true,
            reset: true,
            prev: false,
            play: false,
            next: false,
            rotateLeft: true,
            rotateRight: true,
            flipHorizontal: true,
            flipVertical: true
          }
        }
      })
    }
  }
}
</script>

<style></style>
