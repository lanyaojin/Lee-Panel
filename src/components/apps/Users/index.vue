<script lang="ts" setup>
import { computed, h, onMounted, reactive, ref } from 'vue'
import { NButton, NDataTable, NInput, NSwitch, NTag, useDialog, useMessage } from 'naive-ui'
import type { DataTableColumns } from 'naive-ui'
import EditUser from './EditUser/index.vue'
import { getPublicVisitUser, setPublicVisitUser, deletes as usersDeletes, getList as usersGetList } from '@/api/panel/users'
import { AppPagination, SvgIcon } from '@/components/common'
import { useAuthStore } from '@/store'
import { isImeComposing } from '@/utils/cmn'
import { isApiErrorNotified } from '@/utils/request/apiMessage'
import { t } from '@/locales'
import { AdminAuthRole } from '@/enums/admin'

const message = useMessage()
const authStore = useAuthStore()
const tableIsLoading = ref<boolean>(false)
const editUserDialogShow = ref<boolean>(false)
const keyword = ref<string>('')
const editUserUserInfo = ref<User.Info>()
const dialog = useDialog()
const publicVisitUserId = ref<number | null>(null)
const togglingPublicUserId = ref<number | null>(null)
const totalAdminCount = ref<number | null>(null)
const userList = ref<User.Info[]>([])

function isLastAdmin(row: User.Info): boolean {
  if (row.role !== AdminAuthRole.admin)
    return false
  if (row.status !== undefined && row.status !== 1)
    return false
  return totalAdminCount.value !== null && totalAdminCount.value <= 1
}

async function handleTogglePublicVisit(row: User.Info, nextPublic: boolean) {
  const rowId = row.id as number | undefined
  if (!rowId || togglingPublicUserId.value !== null)
    return
  const isCurrentlyPublic = Boolean(publicVisitUserId.value && publicVisitUserId.value === rowId)
  if (isCurrentlyPublic === nextPublic)
    return

  const prevPublicUserId = publicVisitUserId.value
  // 互斥切换：全站仅允许公开一个账号，打开新账号时另一个自动关闭
  publicVisitUserId.value = nextPublic ? rowId : null
  togglingPublicUserId.value = rowId
  try {
    const res = await setPublicVisitUser(nextPublic ? rowId : null)
    if (res.code === 0) {
      message.success(t('common.success'))
    }
    else {
      publicVisitUserId.value = prevPublicUserId
      if (!isApiErrorNotified(res))
        message.error(res.msg || t('common.failed'))
    }
  }
  catch {
    publicVisitUserId.value = prevPublicUserId
    message.error(t('common.failed'))
  }
  finally {
    togglingPublicUserId.value = null
  }
}

const createColumns = ({
  update,
}: {
  update: (row: User.Info) => void
}): DataTableColumns<User.Info> => {
  return [
    {
      title: t('common.username'),
      key: 'username',
      render(row: User.Info) {
        const badges = []
        if (row.username === authStore.userInfo?.username)
          badges.push(h(NTag, { size: 'tiny', type: 'info', bordered: false }, { default: () => t('adminSettingUsers.currentUseUsername') }))

        return h('div', { class: 'flex items-center gap-1.5 flex-wrap' }, [
          h('span', { class: 'font-medium' }, row.username || '-'),
          ...badges,
        ])
      },
    },
    {
      title: t('apps.itemGroupManage.visibility'),
      key: 'publicVisit',
      width: 136,
      render(row: User.Info) {
        const isPublic = Boolean(publicVisitUserId.value && publicVisitUserId.value === row.id)
        const isBusy = togglingPublicUserId.value !== null
        const isRowLoading = togglingPublicUserId.value === row.id

        return h('div', { class: 'sp-user-visibility-switch' }, [
          h(
            'button',
            {
              type: 'button',
              class: ['sp-user-vis-label', { 'is-active': !isPublic }],
              disabled: isBusy,
              onClick: () => handleTogglePublicVisit(row, false),
            },
            t('apps.itemGroupManage.visibilityPrivate'),
          ),
          h(NSwitch, {
            'size': 'small',
            'value': isPublic,
            'loading': isRowLoading,
            'disabled': isBusy && !isRowLoading,
            'aria-label': `${t('apps.itemGroupManage.visibility')}: ${isPublic ? t('apps.itemGroupManage.visibilityShared') : t('apps.itemGroupManage.visibilityPrivate')}`,
            'onUpdate:value': (val: boolean) => handleTogglePublicVisit(row, val),
          }),
          h(
            'button',
            {
              type: 'button',
              class: ['sp-user-vis-label', { 'is-active is-public': isPublic }],
              disabled: isBusy,
              onClick: () => handleTogglePublicVisit(row, true),
            },
            t('apps.itemGroupManage.visibilityShared'),
          ),
        ])
      },
    },
    {
      title: t('common.nikeName'),
      key: 'name',
    },
    {
      title: t('adminSettingUsers.role'),
      key: 'role',
      render(row) {
        switch (row.role) {
          case AdminAuthRole.admin:
            return h(NTag, { size: 'small', type: 'info', bordered: false }, { default: () => t('common.role.admin') })
          case AdminAuthRole.regularUser:
            return h(NTag, { size: 'small', bordered: false }, { default: () => t('common.role.regularUser') })
          default:
            return '-'
        }
      },
    },
    {
      title: t('common.action'),
      key: 'action',
      width: 96,
      render(row) {
        const isRowToggling = togglingPublicUserId.value === row.id
        const lastAdmin = isLastAdmin(row)
        const deleteDisabled = isRowToggling || lastAdmin
        const deleteTitle = lastAdmin ? t('apiErrorMsg.keepOneAdmin') : t('common.delete')
        return h('div', { class: 'flex items-center gap-2' }, [
          h(
            NButton,
            {
              'size': 'tiny',
              'secondary': true,
              'disabled': isRowToggling,
              'title': t('common.edit'),
              'aria-label': t('common.edit'),
              'onClick': () => update(row),
            },
            { icon: () => h(SvgIcon, { icon: 'lucide:square-pen' }) },
          ),
          h(
            NButton,
            {
              'size': 'tiny',
              'secondary': true,
              'type': lastAdmin ? undefined : 'error',
              'disabled': deleteDisabled,
              'title': deleteTitle,
              'aria-label': deleteTitle,
              'onClick': () => {
                if (deleteDisabled)
                  return
                dialog.warning({
                  title: t('common.warning'),
                  content: t('adminSettingUsers.deletePromptContent', { name: row.name, username: row.username }),
                  positiveText: t('common.confirm'),
                  negativeText: t('common.cancel'),
                  transformOrigin: 'center',
                  onPositiveClick: () => {
                    deletes([row.id as number])
                  },
                })
              },
            },
            { icon: () => h(SvgIcon, { icon: 'lucide:trash-2' }) },
          ),
        ])
      },
    },
  ]
}

const columns = computed<DataTableColumns<User.Info>>(() => createColumns({
  update(row: User.Info) {
    editUserUserInfo.value = { ...row }
    editUserDialogShow.value = true
  },
}))

const userPageSizes = [10, 30, 50, 100]

const pagination = reactive({
  page: 1,
  pageSize: 10,
  itemCount: 0,
})

function handlePageChange(page: number) {
  pagination.page = page
  getList(page)
}

function handlePageSizeChange(pageSize: number) {
  pagination.pageSize = pageSize
  pagination.page = 1
  getList(1)
}

function handleSearchEnter(e: KeyboardEvent) {
  if (isImeComposing(e))
    return
  handleSearch()
}

function handleSearch() {
  pagination.page = 1
  getList(1)
}

function handleAdd() {
  editUserUserInfo.value = {}
  editUserDialogShow.value = true
}

function handleDone() {
  editUserDialogShow.value = false
  message.success(t('common.success'))
  getList(null)
}

let userListSeq = 0

async function getList(page: number | null) {
  const seq = ++userListSeq
  tableIsLoading.value = true
  try {
    const req: AdminUserManage.GetListRequest = {
      page: page || pagination.page,
      limit: pagination.pageSize,
    }
    const kw = keyword.value.trim()
    if (kw)
      req.keyword = kw

    const { code, data } = await usersGetList<Common.ListResponse<User.Info[]> & { adminCount?: number }>(req)
    if (seq !== userListSeq)
      return
    if (code === 0) {
      pagination.itemCount = data.count || 0
      userList.value = data.list || []
      if (typeof data.adminCount === 'number') {
        totalAdminCount.value = data.adminCount
      }
      else if (!kw && req.page === 1 && userList.value.length >= pagination.itemCount) {
        totalAdminCount.value = userList.value.filter(
          u => u.role === AdminAuthRole.admin && (u.status === undefined || u.status === 1),
        ).length
      }
    }
  }
  finally {
    if (seq === userListSeq)
      tableIsLoading.value = false
  }
}

async function deletes(ids: number[]) {
  const res = await usersDeletes(ids)
  if (res.code === 0) {
    if (publicVisitUserId.value && ids.includes(publicVisitUserId.value))
      publicVisitUserId.value = null
    message.success(t('common.deleteSuccess'))
    getList(null)
  }
  else if (!isApiErrorNotified(res)) {
    message.error(res.msg || t('common.deleteFail'))
  }
}

onMounted(() => {
  getPublicVisitUser<User.Info>().then(({ code, data }) => {
    if (code === 0)
      publicVisitUserId.value = data?.id || null
  })
  getList(1)
})
</script>

<template>
  <div class="sp-users-wrap">
    <div class="sp-users-notice">
      {{ $t('adminSettingUsers.alertText') }}
    </div>

    <div class="sp-users-toolbar">
      <div class="flex items-center gap-2 flex-1 max-w-[300px]">
        <NInput
          v-model:value="keyword"
          size="small"
          clearable
          :input-props="{ type: 'search', enterkeyhint: 'search', autocorrect: 'off', autocapitalize: 'none', spellcheck: false }"
          :placeholder="$t('adminSettingUsers.searchPlaceholder')"
          @keydown.enter="handleSearchEnter"
          @clear="handleSearch"
        />
        <NButton size="small" secondary @click="handleSearch">
          {{ $t('common.search') }}
        </NButton>
      </div>

      <NButton type="primary" size="small" @click="handleAdd">
        <template #icon>
          <SvgIcon icon="lucide:user-plus" />
        </template>
        {{ $t('common.add') }}
      </NButton>
    </div>

    <NDataTable
      :columns="columns"
      :data="userList"
      :pagination="false"
      :bordered="false"
      :loading="tableIsLoading"
      :remote="true"
    />

    <AppPagination
      :page="pagination.page"
      :page-size="pagination.pageSize"
      :item-count="pagination.itemCount"
      :page-sizes="userPageSizes"
      :bordered="false"
      @update:page="handlePageChange"
      @update:page-size="handlePageSizeChange"
    />

    <EditUser v-model:visible="editUserDialogShow" :user-info="editUserUserInfo" @done="handleDone" />
  </div>
</template>

<style scoped>
.sp-users-wrap {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.sp-users-notice {
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--sp-ink-secondary);
}

.sp-users-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.sp-users-wrap :deep(.sp-user-visibility-switch) {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}

.sp-users-wrap :deep(.sp-user-vis-label) {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 12px;
  font-weight: 400;
  line-height: 1;
  color: var(--sp-ink-muted);
  cursor: pointer;
  white-space: nowrap;
  user-select: none;
  transition: color var(--sp-dur-fast) var(--sp-ease);
}

.sp-users-wrap :deep(.sp-user-vis-label:hover:not(:disabled)) {
  color: var(--sp-ink);
}

.sp-users-wrap :deep(.sp-user-vis-label.is-active) {
  color: var(--sp-ink);
  font-weight: 500;
}

.sp-users-wrap :deep(.sp-user-vis-label.is-active.is-public) {
  color: var(--sp-accent);
}

.sp-users-wrap :deep(.sp-user-vis-label:disabled) {
  cursor: not-allowed;
  opacity: 0.55;
}
</style>
