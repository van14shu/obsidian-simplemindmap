<template>
  <Sidebar ref="sidebar" :title="$t('codeBlockSidebar.title')">
    <div class="codeBlockContent" :class="{ isDark: isDark }">
      <div class="field">
        <div class="label">{{ $t('codeBlockSidebar.language') }}</div>
        <el-select v-model="lang" size="small" filterable class="select">
          <el-option
            v-for="item in langList"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </div>

      <div class="field">
        <div class="label">{{ $t('codeBlockSidebar.code') }}</div>
        <el-input
          v-model="code"
          :rows="10"
          resize="none"
          type="textarea"
          :placeholder="$t('codeBlockSidebar.placeholder')"
          @keydown.native.stop
        />
      </div>

      <div class="field toggles">
        <div class="toggleRow">
          <div class="label">{{ $t('codeBlockSidebar.wrap') }}</div>
          <el-switch v-model="wrap" />
        </div>
        <div class="toggleRow">
          <div class="label">{{ $t('codeBlockSidebar.lineNumbers') }}</div>
          <el-switch v-model="lineNumbers" />
        </div>
      </div>

      <el-button size="small" type="primary" class="confirm" @click="confirm">{{
        $t('codeBlockSidebar.confirm')
      }}</el-button>
    </div>
  </Sidebar>
</template>

<script>
import Sidebar from './Sidebar.vue'
import { mapState, mapMutations } from 'vuex'

const langList = [
  { label: 'Text', value: 'text' },
  { label: 'JavaScript', value: 'javascript' },
  { label: 'TypeScript', value: 'typescript' },
  { label: 'Python', value: 'python' },
  { label: 'Java', value: 'java' },
  { label: 'C', value: 'c' },
  { label: 'C++', value: 'cpp' },
  { label: 'Go', value: 'go' },
  { label: 'Rust', value: 'rust' },
  { label: 'HTML', value: 'html' },
  { label: 'CSS', value: 'css' },
  { label: 'JSON', value: 'json' },
  { label: 'YAML', value: 'yaml' },
  { label: 'Bash', value: 'bash' },
  { label: 'SQL', value: 'sql' },
  { label: 'Markdown', value: 'markdown' }
]

export default {
  components: {
    Sidebar
  },
  props: {
    mindMap: {
      type: Object
    }
  },
  data() {
    return {
      langList,
      lang: 'text',
      code: '',
      wrap: true,
      lineNumbers: true,
      activeNodes: []
    }
  },
  computed: {
    ...mapState({
      activeSidebar: state => state.activeSidebar,
      isDark: state => state.localConfig.isDark
    })
  },
  watch: {
    activeSidebar(val) {
      this.$refs.sidebar.show = val === 'codeBlockSidebar'
    }
  },
  created() {
    this.$root.$bus.$on('node_active', this.handleNodeActive)
  },
  beforeDestroy() {
    this.$root.$bus.$off('node_active', this.handleNodeActive)
  },
  methods: {
    ...mapMutations(['setActiveSidebar']),

    handleNodeActive(...args) {
      this.activeNodes = [...args[1]]
      if (this.activeNodes.length <= 0 && this.activeSidebar === 'codeBlockSidebar') {
        this.setActiveSidebar(null)
      }
    },

    confirm() {
      if (!this.mindMap || this.activeNodes.length <= 0) return
      if (!this.mindMap.renderer?.hasRichTextPlugin?.()) {
        this.$root.$obsidianAPI.showTip(this.$t('codeBlockSidebar.tip'))
        return
      }
      this.mindMap.execCommand('INSERT_CODE_BLOCK', {
        lang: this.lang,
        code: this.code || '',
        wrap: this.wrap,
        lineNumbers: this.lineNumbers
      })
      this.code = ''
      this.setActiveSidebar(null)
    }
  }
}
</script>

<style lang="less" scoped>
.codeBlockContent {
  padding: 10px;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: hidden;

  &.isDark {
    .label {
      color: #fff;
    }

    /deep/ .el-textarea__inner {
      background-color: transparent;
      color: #fff;
    }
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .label {
    font-size: 13px;
    font-weight: 500;
    color: #333;
  }

  .select {
    width: 100%;
  }

  .toggles {
    gap: 8px;
  }

  .toggleRow {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .confirm {
    width: 100%;
    margin-top: auto;
  }
}
</style>

