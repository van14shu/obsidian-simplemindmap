<template>
  <el-dialog
    class="nodeImageDialog smmElDialog"
    :class="{ isDark: isDark }"
    :title="$t('nodeImage.title')"
    :visible.sync="dialogVisible"
    :width="'90%'"
    :top="isMobile ? '20px' : '15vh'"
    :modal-append-to-body="false"
    :close-on-click-modal="false"
  >
    <div class="tip">{{ $t('nodeImage.tip') }}</div>
    <div class="title">1.{{ $t('nodeImage.selectLocal') }}</div>
    <ImgUpload
      ref="ImgUpload"
      v-model="img"
      style="margin-bottom: 12px;"
      @selectObFile="onImgUploadSelectObFile"
    ></ImgUpload>
    <div class="inputBox">
      <span class="inputTitle" :title="$t('nodeImage.selectVault')"
        >2.{{ $t('nodeImage.selectVault') }}</span
      >
      <el-select
        v-model="obFile"
        filterable
        :placeholder="''"
        class="obFileSelect"
        popper-class="smmObFileSelectPopper"
        clearable
        :remote-method="getObFileList"
        @change="onObFileChange"
      >
        <el-option
          v-for="item in obFileList"
          :key="item.path"
          :label="item.basename"
          :value="item.path"
        >
          <div class="fileName">{{ item.basename }}</div>
          <div class="folder">{{ item.folder }}</div>
        </el-option>
      </el-select>
    </div>
    <div class="inputBox">
      <span class="inputTitle" :title="$t('nodeImage.selectUrl')"
        >3.{{ $t('nodeImage.selectUrl') }}</span
      >
      <el-input
        v-model="imgUrl"
        size="mini"
        placeholder="http://xxx.com/xx.jpg"
        @keydown.native.stop
        @change="onImgUrlChange"
      ></el-input>
    </div>
    <div class="inputBox">
      <span class="inputTitle" :title="$t('nodeImage.imgTitle')">{{
        $t('nodeImage.imgTitle')
      }}</span>
      <el-input v-model="imgTitle" size="mini" @keydown.native.stop></el-input>
    </div>
    <span slot="footer" class="dialog-footer">
      <el-button
        type="danger"
        plain
        @click="removeImage"
        size="small"
        class="smmElButtonSmall"
        :disabled="!img"
        >{{ $t('nodeImage.remove') }}</el-button
      >
      <el-button @click="cancel" size="small" class="smmElButtonSmall">{{
        $t('dialog.cancel')
      }}</el-button>
      <el-button
        type="primary"
        @click="confirm"
        size="small"
        class="smmElButtonSmall"
        >{{ $t('dialog.confirm') }}</el-button
      >
    </span>
  </el-dialog>
</template>

<script>
import ImgUpload from '@/components/ImgUpload/index.vue'
import { getImageSize } from 'simple-mind-map/src/utils/index'
import { mapState } from 'vuex'
import { isNormalUrl } from '@/utils'

// 节点图片内容设置
export default {
  components: {
    ImgUpload
  },
  data() {
    return {
      dialogVisible: false,
      img: '',
      imgUrl: '',
      imgTitle: '',
      activeNodes: null,
      obFileList: [],
      obFile: '',
      allObFileList: null
    }
  },
  computed: {
    ...mapState({
      isDark: state => state.localConfig.isDark,
      isMobile: state => state.isMobile
    })
  },
  watch: {
    img(val) {
      // 以 img 为单一来源，保持另外两个输入框状态一致
      if (!val) {
        this.imgUrl = ''
        this.obFile = ''
        return
      }
      if (isNormalUrl(val)) {
        this.imgUrl = val
        this.obFile = ''
      } else {
        this.obFile = val
        this.imgUrl = ''
      }
    }
  },
  created() {
    this.$root.$bus.$on('node_active', this.handleNodeActive)
    this.$root.$bus.$on('showNodeImage', this.handleShowNodeImage)
  },
  beforeDestroy() {
    this.$root.$bus.$off('node_active', this.handleNodeActive)
    this.$root.$bus.$off('showNodeImage', this.handleShowNodeImage)
  },
  methods: {
    // 保存激活的节点
    handleNodeActive(...args) {
      this.activeNodes = [...args[1]]
    },

    // 显示节点图片设置对话框
    handleShowNodeImage() {
      if (!this.activeNodes || this.activeNodes.length === 0) return
      this.reset()
      this.getObFileList()
      if (this.activeNodes.length > 0) {
        const firstNode = this.activeNodes[0]
        let img = firstNode.getData('image') || ''
        if (img) {
          // 网络图片
          if (isNormalUrl(img)) {
            this.imgUrl = img
            this.img = img
          } else {
            if (this.getFromObFileList(img)) {
              this.obFile = img
            }
            this.img = img
          }
        }
        this.imgTitle = firstNode.getData('imageTitle') || ''
      }
      this.dialogVisible = true
    },

    cancel() {
      this.dialogVisible = false
      this.reset()
    },

    reset() {
      this.img = ''
      this.imgTitle = ''
      this.imgUrl = ''
      this.obFile = ''
      this.obFileList = []
      this.allObFileList = null
    },

    removeImage() {
      if (!this.activeNodes || this.activeNodes.length === 0) {
        this.cancel()
        return
      }
      this.activeNodes.forEach(node => {
        node.setImage(null)
      })
      this.cancel()
    },

    async confirm() {
      try {
        const img = this.img
        // 删除图片（仅从节点移除，不删除Vault文件）
        if (!img) {
          this.removeImage()
          return
        }
        const res = isNormalUrl(img)
          ? await getImageSize(img)
          : await this.$refs.ImgUpload.getSize()
        // 如果是 Vault 路径，先更新 imgMap
        if (img && !isNormalUrl(img) && this.activeNodes.length > 0) {
          const mindMap = this.activeNodes[0].mindMap
          const renderTreeData = mindMap?.renderer?.renderTree?.data
          if (renderTreeData) {
            const imgMap = renderTreeData.imgMap || {}
            if (!imgMap[img]) {
              imgMap[img] = this.$root.$obsidianAPI.getResourcePath(img)
            }
            renderTreeData.imgMap = imgMap
          }
        }
        this.activeNodes.forEach(node => {
          node.setImage({
            url: img || 'none',
            title: this.imgTitle,
            width: res.width || 100,
            height: res.height || 100
          })
        })
        this.cancel()
      } catch (error) {
        console.log(error)
      }
    },

    getFromObFileList(filePath) {
      return this.obFileList.find(item => item.path === filePath)
    },

    // 从Vault获取图片文件列表
    getObFileList(searchText) {
      let list = []
      if (this.allObFileList) {
        list = this.allObFileList
      } else {
        list = this.allObFileList = this.$root.$obsidianAPI
          .getObAllFiles()
          .filter(file => {
            return file.extension.match(/(jpg|jpeg|png|gif|bmp|svg|webp)/i)
          })
          .map(item => {
            return {
              folder: item.parent.path,
              path: item.path,
              basename: item.basename + '.' + item.extension
            }
          })
      }
      if (searchText && searchText.trim()) {
        list = list.filter(item => item.basename.includes(searchText).trim())
      }
      this.obFileList = list.slice(0, 50)
    },

    // 从Vault选择图片
    onObFileChange() {
      if (this.obFile) {
        this.img = this.obFile
      } else {
        this.img = ''
      }
    },

    onImgUploadSelectObFile(filePath) {
      this.img = filePath
    },

    // 网络图片地址输入
    onImgUrlChange() {
      if (this.imgUrl) {
        this.img = this.imgUrl
      } else {
        this.img = ''
      }
    }
  }
}
</script>

<style lang="less" scoped>
.nodeImageDialog {
  /deep/ .el-dialog {
    max-width: 600px;
  }

  /deep/ .el-dialog__body {
    padding: 20px;
    padding-top: 0;
  }

  &.isDark {
    /deep/ .el-dialog__body {
      color: hsla(0, 0%, 100%, 0.6);
    }

    /deep/ .el-dialog__header {
      border-bottom: none;
    }

    /deep/ .el-dialog__footer {
      border-top: none;
    }
  }

  .tip {
    font-size: 13px;
    margin-bottom: 20px;
  }

  .title {
    font-size: 18px;
    margin-bottom: 12px;
  }

  .inputBox {
    display: flex;
    align-items: center;
    margin-bottom: 10px;

    .inputTitle {
      width: 150px;
      flex-shrink: 0;
      font-size: 18px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /deep/ .el-input__icon {
      line-height: 0 !important;
    }
  }
}

.obFileSelect {
  width: 100%;
}
</style>
<style lang="less">
.smmObFileSelectPopper {
  .el-select-dropdown__item {
    height: max-content !important;
    line-height: 20px;
    padding: 8px 20px;

    .folder {
      color: #909090;
    }
  }
}
</style>
