<template>
  <div class="teacher-terminal" :class="{ 'physics-view': standalone && ['overview', 'report'].includes(activeTab) }">
    <!-- ====== 顶栏（含 Tab 导航） ====== -->
    <header class="terminal-head">
      <div class="head-left">
        <img src="/images/jyd-logo.png" alt="JYD" />
        <h1 class="sr-only">{{ navTabs.find(tab => tab.key === activeTab)?.label }} · {{ currentExperimentName }}</h1>
      </div>
      <div class="head-right">
        <div class="user-avatar brand-gradient">{{ userInitial }}</div>
        <span class="user-name">{{ auth.displayName || auth.username }}</span>
        <span class="user-sep" aria-hidden="true" />
        <button type="button" class="logout-link" @click="logout">退出</button>
      </div>
      <nav class="terminal-nav" aria-label="教师工作区">
        <button
          v-for="tab in navTabs"
          :key="tab.key"
          type="button"
          class="nav-tab"
          :class="{ active: activeTab === tab.key }"
          :aria-pressed="activeTab === tab.key"
          @click="activeTab = tab.key"
        >
          <svg class="tab-icon" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" :d="tab.icon" />
            <path v-if="tab.iconFill" :fill="tab.color" :d="tab.iconFill" stroke="none" opacity="0.12" />
          </svg>
          <span class="tab-label">{{ tab.label }}</span>
          <span v-if="tab.badge" class="tab-badge">{{ tab.badge }}</span>
        </button>
      </nav>
    </header>

    <div v-if="experimentContextVisible" class="experiment-context">
      <span>实验</span>
      <ExperimentSelect
        :experiments="experimentOptions"
        :experiment-code="selectedExpCode"
        @experiment-change="onExperimentChange"
      />
      <label v-if="teachingTab" class="teaching-class-label">本次教学班
        <select :value="selectedClass" :disabled="contextLoading || contextBusy || reportBusy" aria-label="本次教学班" @change="onTeachingClassChange($event.target.value)">
          <option value="">未选择教学班</option><option v-for="name in teachingClasses" :key="name" :value="name">{{ name }}</option>
        </select>
      </label>
        <nav v-if="activeTab === 'overview'" class="analysis-menu" aria-label="学情分析菜单">
          <button type="button" :class="{ active: analysisPage === 'overview' }" :aria-pressed="analysisPage === 'overview'" @click="analysisPage = 'overview'">学情总览</button>
          <button type="button" :class="{ active: analysisPage === 'learning' }" :aria-pressed="analysisPage === 'learning'" @click="analysisPage = 'learning'">学习统计</button>
          <button type="button" :class="{ active: analysisPage === 'feedback' }" :aria-pressed="analysisPage === 'feedback'" @click="analysisPage = 'feedback'">问答反馈</button>
        </nav>
    </div>
    <p v-if="loadError && experimentContextVisible" class="teacher-load-error" role="alert">{{ loadError }} <button @click="refresh">重试</button></p>
    <p v-if="teachingTab && contextError" class="teacher-load-error" role="alert">{{ contextError }} <button @click="loadTeachingContext">重试</button></p>
    <!-- ====== 加载/空 ====== -->
    <div v-if="loading && !loadedOnce && !['camera', 'overview', 'experiments'].includes(activeTab)" class="terminal-state">加载中…</div>
    <div v-else-if="!selectedExpCode && !['camera', 'overview', 'experiments'].includes(activeTab)" class="terminal-state">暂无可查看的实验。</div>
    <div v-else-if="teachingTab && (contextLoading || contextBusy)" class="terminal-state">加载中…</div>
    <div v-else-if="teachingTab && !selectedClass" class="terminal-state">当前实验未选择教学班</div>

    <!-- ====== 内容区 ====== -->
    <div v-else class="terminal-content">
      <TeacherExperimentManagement v-show="activeTab === 'experiments'" @saved="onExperimentConfigSaved" @simulation="openSimulation" />

      <!-- ========== Tab 1: 学情总览 ========== -->
      <div v-show="activeTab === 'overview'" class="analysis-shell">

        <div class="analysis-content">
      <div v-show="analysisPage === 'overview'" class="tab-panel overview-panel">
        <div class="overview-toolbar">
          <input v-model.trim="overviewSearch" class="class-search" type="search" aria-label="搜索学情" placeholder="搜索班级、学号或姓名" />
          <div v-if="standalone" class="overview-summary lab-filters">
            <select v-model="progressFilter" aria-label="仿真状态">
              <option value="">全部状态</option>
              <option v-for="(label, key) in statusLabels" :key="key" :value="key">{{ label }}</option>
            </select>
            <button type="button" :disabled="loading" @click="refresh">{{ loading ? '刷新中…' : '刷新' }}</button>
          </div>
          <div v-else class="overview-summary">
            <span>共 {{ overviewStudents.length }} 条记录</span>
            <span class="sep">·</span>
            <span>{{ overviewStudents.filter(s => s.status === 'ACTIVE').length }} 进行中</span>
            <span class="sep">·</span>
            <span>{{ finishedCount }} 已完成</span>
            <span class="sep">·</span><span>{{ overviewStudents.filter(s => overviewReportStatus(s).key !== 'missing').length }} 已交报告</span>
          </div>
        </div>

        <div class="overview-body">
          <!-- 按班级分组的学情列表 -->
          <section class="student-grid-section">
            <div v-if="standalone && (simulationError || (loading && !overviewStudents.length))" class="empty-state" role="status">
              {{ simulationError || '加载中…' }}
              <button v-if="simulationError" type="button" @click="refresh">重试</button>
            </div>
            <div v-else-if="standalone && !loadError && !classroomStudents.length" class="empty-state">暂无已分配学生 <button type="button" @click="activeTab = 'students'">分配实验</button></div>
            <div v-else-if="!overviewStudents.length" class="empty-state">{{ overviewSearch || progressFilter ? '无匹配班级或学生。' : '暂无学生记录。' }}</div>
            <div v-else class="class-list custom-scroll">
              <div
                v-for="grp in overviewGroups"
                :key="grp.name"
                class="class-group"
                :class="{ expanded: expandedClasses[grp.name] !== false }"
              >
                <button type="button" class="class-group-header" :aria-expanded="expandedClasses[grp.name] !== false" @click="toggleClassExpand(grp.name)">
                  <svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                  <span class="class-name">{{ grp.name }}</span>
                  <span class="class-stats">
                    <span class="stat-chip">{{ grp.totalStudents }} 人</span>
                    <span v-if="grp.activeCount" class="stat-chip active-chip">{{ grp.activeCount }} 进行中</span>
                    <span v-if="grp.finishedCount" class="stat-chip done-chip">{{ grp.finishedCount }} {{ standalone ? '已通过' : '已完成' }}</span>
                    <span v-if="grp.reportCount" class="stat-chip report-chip">{{ grp.reportCount }} 已交报告</span>
                  </span>
                </button>
                <div v-if="expandedClasses[grp.name] !== false" class="class-group-body">
                  <div v-if="grp.students.length" class="learn-table">
                    <div v-if="standalone" class="learn-columns">
                      <span>姓名 / 学号</span><span>仿真进度</span><span>状态</span><span>用时</span><span>测量次数</span><span>违规次数</span>
                    </div>
                    <div v-else class="learn-columns">
                      <span>姓名 / 学号</span><span>当前步骤</span><span>实验状态</span><span>用时</span><span>求助</span><span>纠错</span><span>报告</span>
                    </div>
                    <button
                      v-for="row in grp.students"
                      :key="row.studentClass + '|' + row.userId"
                      type="button"
                      class="learn-card"
                      :class="{
                        'learn-card--active': selectedUserId === row.userId && selectedStudentClass === row.studentClass
                      }"
                      @click="selectClassStudent(row)"
                    >
                      <span><strong>{{ row.studentName }}</strong><span class="learn-identity">{{ row.username || '学号未填写' }}</span></span>
                      <template v-if="standalone">
                        <PhysicsLabProgress class="lab-row-progress" :attempt="row.latest" />
                        <span class="lab-state" :class="row.latestStatus">{{ statusLabels[row.latestStatus] }}</span>
                        <span class="lab-time">{{ duration(row.latest?.durationSeconds) }}</span>
                        <span class="lab-count">{{ row.latest?.recordCount ?? '—' }}</span>
                        <span class="lab-violations">{{ row.latest?.violationCount ?? '—' }}</span>
                      </template>
                      <template v-else>
                        <span class="learn-step">{{ row.stepTitle || '未开始' }}</span>
                        <span class="learn-status">{{ row.status === 'ACTIVE' ? '进行中' : row.status === 'FINISHED' ? '已完成' : '未开始' }}</span>
                        <span>{{ row.status === 'ACTIVE' || row.status === 'FINISHED' ? (row.minutesOnSession ?? 0) + ' 分钟' : '—' }}</span>
                        <span class="learn-help">{{ row.helpCount ?? 0 }}</span>
                        <span class="learn-errors">{{ row.errorPointCount ?? 0 }}</span>
                        <span class="report-badge" :class="overviewReportStatus(row).key">{{ overviewReportStatus(row).label }}</span>
                      </template>
                    </button>
                  </div>
                  <p v-else class="class-empty">本实验未分配学生</p>
                </div>
              </div>
            </div>
            <ListPagination v-model:page="overviewPage" v-model:page-size="overviewSize" :total="overviewTotal" />
          </section>

          <!-- 学生详情面板 -->
          <transition name="slide-fade">
            <aside v-if="selectedStudent" class="detail-panel">
              <div class="detail-header">
                <div>
                  <h2>{{ selectedStudent.studentName }}</h2>
                  <p class="detail-class">班级：{{ selectedStudent.studentClass || '未分班' }}</p>
                  <p class="detail-class">学号：{{ selectedStudent.username || '—' }}</p>
                </div>
                <span v-if="standalone" class="lab-state" :class="selectedStudent.latestStatus">{{ statusLabels[selectedStudent.latestStatus] }}</span>
                <span v-else class="state-pill" :class="selectedStudent.status === 'ACTIVE' ? 'active' : selectedStudent.status === 'FINISHED' ? 'done' : 'idle'">
                  {{ selectedStudent.status === 'ACTIVE' ? '进行中' : selectedStudent.status === 'FINISHED' ? '已完成' : '未开始' }}
                </span>
              </div>

              <template v-if="standalone">
                <div class="detail-stats">
                  <div><span>最近一次</span><strong>{{ selectedStudent.latest ? '第 ' + selectedStudent.latest.attemptNo + ' 次' : '—' }}</strong></div>
                  <div><span>更新时间</span><strong>{{ dateTime(selectedStudent.latest?.updatedAt) || '—' }}</strong></div>
                  <div><span>仿真总分 / 100</span><strong>{{ selectedStudent.simulation.totalScore ?? '—' }}</strong></div>
                  <div><span>计分记录</span><strong>{{ selectedStudent.best ? '第 ' + selectedStudent.best.attemptNo + ' 次' : '—' }}</strong></div>
                </div>
                <div v-if="selectedStudent.latest" class="detail-quick-actions">
                  <button type="button" @click="openLabDetail(selectedStudent)">查看仿真详情</button>
                </div>
              </template>
              <div v-else class="detail-stats">
                <div>
                  <span>预习完成</span>
                  <strong :class="selectedStudent.preLabCompleted ? 'ok-text' : 'bad-text'">
                    {{ selectedStudent.preLabCompleted ? '是' : '否' }}
                  </strong>
                </div>
                <div>
                  <span>实验报告</span>
                  <strong class="detail-report-status" :class="overviewReportStatus(selectedStudent).key">
                    {{ overviewReportStatus(selectedStudent).label }}
                  </strong>
                </div>
              </div>

              <div v-if="selectedStudent.recentCorrectionTypes?.length" class="detail-section">
                <h3>近期纠错类型</h3>
                <div class="tag-list">
                  <span v-for="t in selectedStudent.recentCorrectionTypes" :key="t" class="tag-item">{{ t }}</span>
                </div>
              </div>

              <div v-if="!standalone" class="detail-quick-actions">
                <button type="button" @click="activeTab = 'camera'">课堂巡视</button>
                <button type="button" @click="showStudentFeedback(selectedStudent)">查看问答反馈</button>
              </div>
            </aside>
          </transition>
        </div>
      </div>
      <div v-if="activeTab === 'overview' && analysisPage === 'learning'" class="tab-panel learning-tab"><TeacherLearningPanel :experiment-code="selectedExpCode" /></div>
      <!-- ========== Tab 3: 问答反馈 ========== -->
      <div v-show="analysisPage === 'feedback'" class="tab-panel">
        <!-- 列表视图 -->
        <div v-if="feedbackError" class="empty-state" role="alert">{{ feedbackError }} <button type="button" @click="refresh">重试</button></div>
        <template v-else-if="!selectedFeedbackId">
          <div class="fb-tabs">
            <span v-if="feedbackStudent" class="feedback-student">
              {{ feedbackStudent.studentName }}
              <button type="button" @click="feedbackStudent = null">查看全部学生</button>
            </span>
            <button type="button" class="fb-tab" :class="{ active: feedbackFilter === 'PENDING' }" @click="feedbackFilter = 'PENDING'">
              待审核 ({{ unprocessedCount }})
            </button>
            <button type="button" class="fb-tab" :class="{ active: feedbackFilter === 'HELPFUL' }" @click="feedbackFilter = 'HELPFUL'">
              有帮助 ({{ helpfulReviewedCount }})
            </button>
            <button type="button" class="fb-tab" :class="{ active: feedbackFilter === 'NOT_HELPFUL' }" @click="feedbackFilter = 'NOT_HELPFUL'">
              无帮助 ({{ notHelpfulReviewedCount }})
            </button>
          </div>

          <div v-if="!filteredFeedback.length" class="empty-state">{{ feedbackEmptyHint }}</div>
          <div v-else class="fb-list-wrap custom-scroll">
            <div class="fb-list-head">
              <span class="fb-col-student">学生</span>
              <span class="fb-col-step">步骤</span>
              <span class="fb-col-question">提问内容</span>
              <span class="fb-col-reply">回复内容</span>
              <span class="fb-col-time">时间</span>
              <span class="fb-col-status">状态</span>
            </div>
            <button type="button"
              v-for="item in feedbackItems"
              :key="item.id"
              class="fb-list-row"
              :class="{ unprocessed: !isFeedbackProcessed(item) }"
              @click="selectedFeedbackId = item.id"
            >
              <span class="fb-col-student">
                <strong>{{ item.studentName }}</strong>
              </span>
              <span class="fb-col-step">{{ item.stepId || '—' }}</span>
              <span class="fb-col-question" :title="item.userQuestion || ''">{{ item.userQuestion || '（学生未输入问题文本）' }}</span>
              <span class="fb-col-reply" :title="replyPreview(item.aiReply)">{{ replyPreview(item.aiReply) || '（暂无 AI 回复内容）' }}</span>
              <span class="fb-col-time">{{ formatTime(item.createdAt) }}</span>
              <span class="fb-col-status">
                <span v-if="!isFeedbackProcessed(item)" class="fb-badge fb-badge--pending">
                  学生：{{ ratingLabel(studentRatingOf(item)) }}
                </span>
                <span v-else class="fb-badge" :class="item.rating === 'HELPFUL' ? 'fb-badge--ok' : 'fb-badge--bad'">
                  {{ ratingLabel(item.rating) }}
                </span>
              </span>
            </button>
          </div>
          <ListPagination v-model:page="feedbackPage" v-model:page-size="feedbackSize" :total="feedbackTotal" />
        </template>

        <!-- 详情视图 -->
        <template v-else-if="selectedFeedbackDetail">
          <div class="fb-detail-top">
            <button type="button" class="back-btn" @click="selectedFeedbackId = null">
              <svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" class="back-icon">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
              返回列表
            </button>
            <span class="fb-detail-time">{{ formatTime(selectedFeedbackDetail.createdAt) }}</span>
          </div>

          <div class="fb-detail-body custom-scroll">
            <div class="fb-detail-student">
              <strong>{{ selectedFeedbackDetail.studentName }}</strong>
              <span>步骤 {{ selectedFeedbackDetail.stepId || '—' }} · {{ selectedFeedbackDetail.experimentName || '—' }}</span>
            </div>

            <div class="fb-student-mark">
              学生标记为「{{ ratingLabel(studentRatingOf(selectedFeedbackDetail)) }}」
              <span v-if="isFeedbackProcessed(selectedFeedbackDetail) && studentRatingOf(selectedFeedbackDetail) !== selectedFeedbackDetail.rating">
                ，教师已改判为「{{ ratingLabel(selectedFeedbackDetail.rating) }}」
              </span>
            </div>

            <div class="fb-detail-block fb-detail-q">
              <span class="fb-detail-role">学生提问</span>
              <p>{{ selectedFeedbackDetail.userQuestion || '（学生未输入问题文本）' }}</p>
            </div>

            <div class="fb-detail-block fb-detail-a">
              <span class="fb-detail-role">AI 回复</span>
              <p>{{ plainText(selectedFeedbackDetail.aiReply) || '（暂无 AI 回复内容）' }}</p>
            </div>

            <div class="fb-detail-footer">
              <div class="fb-review-actions">
                <button
                  type="button"
                  class="fb-process-btn fb-process-btn--ok"
                  :disabled="reviewingFeedback"
                  :class="{ current: isFeedbackProcessed(selectedFeedbackDetail) && selectedFeedbackDetail.rating === 'HELPFUL' }"
                  @click="reviewFeedback(selectedFeedbackDetail.id, 'HELPFUL')"
                >
                  {{ reviewingFeedback ? '提交中…' : '判为有帮助' }}
                </button>
                <button
                  type="button"
                  class="fb-process-btn fb-process-btn--bad"
                  :disabled="reviewingFeedback"
                  :class="{ current: isFeedbackProcessed(selectedFeedbackDetail) && selectedFeedbackDetail.rating === 'NOT_HELPFUL' }"
                  @click="reviewFeedback(selectedFeedbackDetail.id, 'NOT_HELPFUL')"
                >
                  {{ reviewingFeedback ? '提交中…' : '判为无帮助' }}
                </button>
              </div>
            </div>
          </div>
        </template>
      </div>

        </div>
      </div>

      <!-- ========== Tab 2: 学生管理 ========== -->
      <div v-show="activeTab === 'students'" class="tab-panel student-manage-panel">
        <StudentManagePanel
          :experiment-steps="assignmentSteps"
          :standalone="standalone"
          :experiment-code="selectedExpCode"
          :experiment-name="currentExperimentName"
          :all-students="students"
          @refresh="refresh"
        />
      </div>

      <!-- ========== Tab 4: 摄像头监控 ========== -->
      <div v-show="activeTab === 'camera'" class="tab-panel camera-tab">
        <TeacherWorkstationMonitor :active="activeTab === 'camera'" />
      </div>

      <div v-show="activeTab === 'process'" class="tab-panel process-tab">
        <TeacherProcessAssessment v-if="selectedClass" :key="selectedExpCode + '|' + selectedClass" :active="activeTab === 'process' && !loading && !contextBusy" :experiment-code="selectedExpCode" :class-name="selectedClass" />
      </div>
      <!-- ========== Tab 5: 报告分析 ========== -->
      <PhysicsLabDetail v-if="standalone && simulationRow" :row="simulationRow" :experiment-name="currentExperimentName" @close="simulationRow = null" />
      <SimulationResultDialog v-else-if="simulationRow" :row="simulationRow" :experiment-code="selectedExpCode" @close="simulationRow = null" />
      <TeacherReportTable v-show="activeTab === 'report' && reportPage === 'list'" :key="selectedExpCode"
        :rows="reportsByClass.flatMap(group => group.students)"
        :standalone="standalone" :has-simulation="!!selectedExperiment?.simulation?.url" :loading="loading" :exporting="exportingEvaluation"
        :export-error="exportError" :simulation-error="simulationError" :load-error="loadError"
        @simulation="simulationRow = $event" @lab-detail="openLabDetail" @assign="activeTab = 'students'"
        @review="openReportReview" @review-all="openAllReports"
        @export-grades="exportEvaluation('grades', $event)" @export-reports="exportEvaluation('reports')"
        @process="openProcessDetail" @download="downloadReportRow" @refresh="refresh" />
      <div v-show="activeTab === 'report' && reportPage === 'review'" class="tab-panel report-workspace" :class="{ immersive: reportImmersive, 'compact-list': reportCompactList, 'single-review': reviewStudentId != null }">
        <div class="report-workspace-toolbar">
          <button type="button" :disabled="reportBusy" @click="reportPage = 'list'">← 返回评价列表</button><span v-if="reviewStudentId == null">{{ submittedReportCount }} 份已提交</span>
          <div class="workspace-actions">
            <nav v-if="reviewStudentId == null && reportNavigation.length > 1" class="report-pagination" aria-label="切换报告">
              <button type="button" :disabled="reportBusy || previewLoading || reportSelectionIndex <= 0" @click="navigateReport(-1)">上一份</button><span>{{ reportSelectionIndex + 1 }} / {{ reportNavigation.length }}</span><button type="button" :disabled="reportBusy || previewLoading || reportSelectionIndex < 0 || reportSelectionIndex >= reportNavigation.length - 1" @click="navigateReport(1)">下一份</button>
            </nav>
            <button v-if="reviewStudentId == null" type="button" :aria-pressed="reportCompactList" @click="reportCompactList = !reportCompactList">{{ reportCompactList ? '展开名单' : '精简名单' }}</button>
            <button type="button" :aria-pressed="reportImmersive" @click="reportImmersive = !reportImmersive">{{ reportImmersive ? '退出全屏' : '全屏批改' }}</button>
          </div>
        </div>
        <div class="report-layout">
          <section v-if="reviewStudentId == null" class="report-list-section" aria-label="学生报告列表">
            <div class="report-status-tabs" role="group" aria-label="报告状态">
              <button v-for="status in reportStatuses" :key="status.key" type="button" :class="{ active: reportStateFilter === status.key }" :aria-pressed="reportStateFilter === status.key" :disabled="reportBusy" @click="reportStateFilter = status.key">{{ status.label }} <span>{{ status.count }}</span></button>
            </div>
            <div class="report-list-filters">
              <input v-model.trim="reportSearch" :disabled="reportBusy" type="search" aria-label="搜索报告" placeholder="搜索班级、学号或姓名" />
              <select v-model="reportClassFilter" :disabled="reportBusy" aria-label="筛选报告班级">
                <option value="">全部班级</option>
                <option v-for="group in reportsByClass" :key="group.className" :value="group.className">{{ group.className }}</option>
              </select>
              <select v-model="reportSortField" :disabled="reportBusy" aria-label="报告排序字段"><option value="time">提交时间</option><option value="name">学生姓名</option><option value="score">实验得分</option></select>
              <select v-model="reportSortDirection" :disabled="reportBusy" aria-label="报告排序方向"><option value="desc">降序</option><option value="asc">升序</option></select>
            </div>
            <div v-if="!filteredReportsByClass.length" class="empty-state">暂无符合条件的学生。</div>
            <div v-else class="report-class-list custom-scroll">
              <div v-for="grp in reviewGroups" :key="grp.className" class="class-group" :class="{ expanded: expandedClasses[grp.className] !== false }">
                <button type="button" class="class-group-header" :aria-expanded="expandedClasses[grp.className] !== false" @click="toggleClassExpand(grp.className)">
                  <span class="class-name">{{ grp.className }}</span><span class="class-stats">{{ grp.totalStudents }} 人</span>
                </button>
                <div v-if="expandedClasses[grp.className] !== false" class="class-group-body">
                  <button v-for="stu in grp.students" :key="stu.studentClass + '|' + stu.userId" type="button" class="student-report-row"
                    :class="{ active: stu.report && selectedReportId === stu.report.sessionId }" :disabled="reportBusy || !stu.submitted"
                    :aria-pressed="!!stu.report && selectedReportId === stu.report.sessionId" @click="selectReportItem(stu.report?.sessionId || stu.sessionId)">
                    <span class="report-student-heading"><strong>{{ stu.studentName }}</strong><span class="report-status-badge" :class="stu.report?.gradingCompleted ? 'graded' : stu.submitted ? 'waiting' : 'unsubmitted'">{{ stu.report?.gradingCompleted ? '已批改' : stu.submitted ? '待批改' : '未提交' }}</span></span>
                    <span class="report-student-id">{{ stu.username || '—' }}</span>
                    <span class="report-submission-time">{{ stu.submitted ? '提交：' + formatTime(stu.report?.reportSubmittedAt) : '报告尚未提交' }}</span>
                    <span class="report-student-scores"><span>AI 预评 <b>{{ stu.report?.aiReviewScore ?? '—' }}</b></span><span>实验得分 <b>{{ stu.report?.teacherScore ?? '—' }}</b><small>/100</small></span></span>
                  </button>
                </div>
              </div>
            </div>
            <ListPagination compact v-model:page="reviewPage" v-model:page-size="reviewSize" :total="reviewTotal" :disabled="reportBusy" />
          </section>
          <section class="report-detail-section" aria-label="报告正文">
            <div v-if="!selectedReportItem" class="empty-state">{{ reportStateFilter === 'pending' ? '学生提交后可查看报告。' : '请选择左侧学生查看报告。' }}</div>
            <template v-else>
              <header class="rd-head">
                <div><h2>{{ selectedReportItem.studentName }}</h2><p>{{ selectedReportItem.studentClass }} · {{ selectedReportItem.username || '报告 #' + selectedReportItem.sessionId }}</p></div>
                <div class="rd-actions"><ProcessRecordDownload :key="selectedReportItem.sessionId" :session-id="selectedReportItem.sessionId" teacher /><button type="button" @click="downloadReport(selectedReportItem.sessionId, selectedReportItem.experimentName)">下载报告</button></div>
              </header>
              <nav v-if="!selectedReportPreview?.reportFileName" class="report-section-nav custom-scroll" aria-label="报告章节">
                <button v-for="(section, index) in reportSections" :key="section.key" type="button" :class="{ active: reportActiveSection === section.key }" :aria-current="reportActiveSection === section.key ? 'location' : undefined" :disabled="previewLoading || !selectedReportPreview" @click="goToReportSection(section.key)"><span>{{ index + 1 }}</span>{{ section.label.replace(/^\d+\.\s*/, '') }}</button>
              </nav>
              <div v-if="previewLoading" class="empty-state" role="status">正在读取报告…</div>
              <div v-else-if="selectedReportPreview" class="rd-body custom-scroll"><ReportFilePreview v-if="selectedReportPreview.reportFileName && reportPage === 'review' && activeTab === 'report'" :session-id="selectedReportId" :file-name="selectedReportPreview.reportFileName" :file-type="selectedReportPreview.reportFileType" /><StudentReportDocument v-else-if="!selectedReportPreview.reportFileName" ref="reportDocument" :report="selectedReportPreview" compact /><ProcessCheckAppendix v-if="selectedReportPreview.reportFileName" :records="selectedReportPreview.processCheckRecords || []" /></div>
              <div v-else class="empty-state">报告读取失败，请<button type="button" @click="loadPreviewReport(selectedReportId)">重试</button>。</div>
            </template>
          </section>
          <ReportGradingPanel v-if="selectedReportItem"
            :process-assessment="selectedReportPreview?.processAssessment" :overall-score="selectedReportPreview?.overallScore"
            :published-report-score="selectedReportPreview?.teacherScore" :process-weight="selectedReportPreview?.processScoreWeight ?? 40"
            :session-id="selectedReportItem.sessionId" v-model:score="gradeScore" v-model:comment="gradeComment" :max-score="100"
            :ai-score="aiReviewScore" :ai-comment="aiReviewComment" :review-error="reviewError" :reviewing="reviewingReport" :saving="savingGrade"
            :loading="previewLoading || !selectedReportPreview" :grading-completed="gradingCompleted" :draft-pending="gradeDraftPending"
            @ai-review="runAiReviewInPlace" @finish="finishGrade" />
          <aside v-else class="report-grade-empty empty-state">选择报告后开始批改</aside>
        </div>
      </div>
    </div>

    <ReportModal
      :visible="reportVisible"
      :report="selectedReport"
      :downloading="downloadingReport"
      :reviewing="reviewingReport"
      :review-text="reviewText"
      :review-from-dify="reviewFromDify"
      :review-error="reviewError"
      :review-score="aiReviewScore"
      :review-comment="aiReviewComment"
      @close="closeReport"
      @download-docx="downloadSelectedReport"
      @ai-review="runAiReview"
    />
  </div>
</template>

<script setup>
import ListPagination from '../components/common/ListPagination.vue'
import TeacherExperimentManagement from '../components/teacher/TeacherExperimentManagement.vue'
import ProcessCheckAppendix from '../components/experiment/ProcessCheckAppendix.vue'
import ProcessRecordDownload from '../components/experiment/ProcessRecordDownload.vue'
import { usePagination } from '../composables/usePagination'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { experimentApi, teacherApi } from '../api'
import { REPORT_SECTION_DEFS } from '../utils/sessionReport'
import { useAuthStore } from '../stores/auth'
import ReportModal from '../components/modals/ReportModal.vue'
import ExperimentSelect from '../components/layout/ExperimentSelect.vue'
import StudentReportDocument from '../components/teacher/StudentReportDocument.vue'
import ReportGradingPanel from '../components/teacher/ReportGradingPanel.vue'
import StudentManagePanel from '../components/teacher/StudentManagePanel.vue'
import TeacherWorkstationMonitor from '../components/teacher/TeacherWorkstationMonitor.vue'
import TeacherLearningPanel from '../components/teacher/TeacherLearningPanel.vue'
import TeacherProcessAssessment from '../components/teacher/TeacherProcessAssessment.vue'
import TeacherReportTable from '../components/teacher/TeacherReportTable.vue'
import PhysicsLabDetail from '../components/teacher/PhysicsLabDetail.vue'
import PhysicsLabProgress from '../components/teacher/PhysicsLabProgress.vue'
import { dateTime, duration, statusLabels, studentResults } from '../utils/physicsLabResults.js'
import SimulationResultDialog from '../components/teacher/SimulationResultDialog.vue'
import ReportFilePreview from '../components/teacher/ReportFilePreview.vue'

const CURRENT_EXP_KEY = 'wxz_teacher_current_exp'
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const userInitial = computed(() => {
  const n = (auth.displayName || auth.username || '').trim()
  return n ? n.charAt(0) : '用'
})

const loading = ref(false)
const loadedOnce = ref(false)
const experiments = ref([])
const overview = ref(null)
const classroom = ref(null)
const reports = ref([])
const simulationResults = ref([]), simulationRow = ref(null)
const labAttempts = shallowRef(null), progressFilter = ref('')
const simulationError = ref('')
const feedbackList = ref([]), feedbackError = ref('')
const selectedFeedbackId = ref(null)
const students = ref([])
const selectedExpCode = ref('')
const selectedClass = ref(''), teachingClasses = ref([]), contextBusy = ref(false)
const contextLoading = ref(false), contextError = ref('')
let contextSequence = 0
const activeTab = ref(['report', 'experiments'].includes(route.query.tab) ? route.query.tab : 'overview')
const reportPage = ref('list')
const reviewStudentId = ref(null), evaluationClasses = ref([])
const exportingEvaluation = ref(''), exportError = ref('')
watch(activeTab, tab => { if (tab === 'report') reportPage.value = 'list' })
async function openReportReview(row) {
  if (!row.submitted || reportBusy.value) return
  reviewStudentId.value = row.report?.sessionId || row.sessionId
  reportSearch.value = ''; reportClassFilter.value = ''; reportStateFilter.value = 'all'
  await nextTick()
  selectReportItem(row.report?.sessionId || row.sessionId)
  reportPage.value = 'review'
}
async function openAllReports() {
  if (reportBusy.value) return
  reviewStudentId.value = null
  reportSearch.value = ''; reportClassFilter.value = ''; reportStateFilter.value = 'all'
  await nextTick()
  const pending = reportsByClass.value.flatMap(group => group.students).find(row => row.submitted && !row.report?.gradingCompleted)
  selectReportItem(pending?.report?.sessionId || reportNavigation.value[0])
  reportPage.value = 'review'
}
function openLabDetail(row, current = row.latest) {
  if (current) simulationRow.value = { ...row, current }
}
async function exportEvaluation(kind, selection) {
  if (exportingEvaluation.value) return
  const code = selectedExpCode.value, name = currentExperimentName.value
  exportingEvaluation.value = kind; exportError.value = ''
  try {
    if (standalone.value && kind === 'grades') {
      if (loading.value || loadError.value || simulationError.value || !selection?.rows.length) return
      const { exportPhysicsGrades } = await import('../components/teacher/physicsLabWorkbook.js')
      exportPhysicsGrades(name, selection.scope, selection.rows)
      return
    }
    const { data } = await (kind === 'grades' ? teacherApi.exportGrades(code) : teacherApi.exportReports(code))
    const url = URL.createObjectURL(data), link = document.createElement('a')
    link.href = url; link.download = `${name}-${kind === 'grades' ? '实验成绩.xlsx' : '全部实验报告.zip'}`; link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (e) {
    let message = e.response?.data?.message
    if (e.response?.data instanceof Blob) { try { message = JSON.parse(await e.response.data.text()).message } catch {} }
    exportError.value = message || '导出失败，请重试'
  } finally { exportingEvaluation.value = '' }
}
function openProcessDetail(row) {
  const id = row.report?.sessionId || row.sessionId
  if (id) router.push({ name: 'teacher-process-detail', params: { sessionId: id } })
}
function downloadReportRow(row) { return downloadReport(row.report?.sessionId || row.sessionId, row.report?.experimentName) }
const teachingTab = computed(() => activeTab.value === 'process')
const analysisPage = ref('overview')
const experimentContextVisible = computed(() => !['camera', 'experiments'].includes(activeTab.value))
const loadError=ref('')
let teachingLoadSequence=0,previewSequence=0
const selectedStudentClass = ref(''), reportStateFilter = ref('all')
const reportClassFilter = ref(''), reportSortField = ref('time'), reportSortDirection = ref('desc')
const reportCompactList = ref(false), reportImmersive = ref(false)
const reportActiveSection = ref('purpose'), reportDocument = ref(null)
const reportSections = REPORT_SECTION_DEFS
const aiReviewScore = ref(null)
const gradeDrafts = ref({})
const gradeBaseline = ref({ score: null, comment: '' })
const reportBusy = computed(() => reviewingReport.value || savingGrade.value)
const gradeDraftPending = computed(() => gradeScore.value !== gradeBaseline.value.score || gradeComment.value !== gradeBaseline.value.comment)
const reportStatuses = computed(() => {
  const rows = reportsByClass.value.filter(group => !reportClassFilter.value || group.className === reportClassFilter.value)
    .flatMap(group => group.students).filter(student => matchesStudent(student, reportSearch.value))
  return [
    { key: 'all', label: '全部', count: rows.length },
    { key: 'submitted', label: '待批改', count: rows.filter(s => s.submitted && !s.report?.gradingCompleted).length },
    { key: 'graded', label: '已批改', count: rows.filter(s => s.submitted && s.report?.gradingCompleted).length },
    { key: 'pending', label: '未提交', count: rows.filter(s => !s.submitted).length }
  ]
})
const reportNavigation = computed(() => filteredReportsByClass.value.flatMap(group => group.students).filter(s => s.submitted && s.report).map(s => s.report.sessionId))
const reportSelectionIndex = computed(() => reportNavigation.value.indexOf(selectedReportId.value))
function goToReportSection(key) {
  reportActiveSection.value = key
  reportDocument.value?.scrollToSection(key)
}
function navigateReport(direction) {
  const id = reportNavigation.value[reportSelectionIndex.value + direction]
  if (id != null) selectReportItem(id)
}
function rememberGradeDraft(sessionId) {
  if (sessionId == null || previewLoading.value) return
  if (gradeDraftPending.value) gradeDrafts.value[sessionId] = { score: gradeScore.value, comment: gradeComment.value }
  else delete gradeDrafts.value[sessionId]
}
const overviewSearch = ref(''), reportSearch = ref('')
const requestScope = computed(() => ({ experimentCode: selectedExpCode.value }))
function matchesStudent(student, query) {
  return !query || [student.studentClass || '未分班', student.studentName, student.displayName, student.username]
    .some(value => String(value || '').toLowerCase().includes(query.toLowerCase()))
}
function selectClassStudent(row){selectedUserId.value=row.userId;selectedStudentClass.value=row.studentClass}
const filteredReportsByClass = computed(() => reportsByClass.value
  .filter(group => !reportClassFilter.value || group.className === reportClassFilter.value)
  .map(group => ({ ...group, students: group.students.filter(student =>
    (reviewStudentId.value == null || student.report?.sessionId === reviewStudentId.value) && matchesStudent(student, reportSearch.value) && (reportStateFilter.value === 'all' ||
    (reportStateFilter.value === 'pending' && !student.submitted) ||
    (reportStateFilter.value === 'submitted' && student.submitted && !student.report?.gradingCompleted) ||
    (reportStateFilter.value === 'graded' && student.submitted && student.report?.gradingCompleted))
  ).sort((a, b) => {
    const value = student => reportSortField.value === 'name' ? student.studentName || ''
      : reportSortField.value === 'score' ? student.report?.teacherScore ?? -1
      : timeValue(student.report?.reportSubmittedAt)
    const av = value(a), bv = value(b)
    const comparison = typeof av === 'string' ? av.localeCompare(bv, 'zh-CN') : av - bv
    return reportSortDirection.value === 'asc' ? comparison : -comparison
  }) })).filter(group => group.students.length))


const selectedUserId = ref(null)
const feedbackFilter = ref('PENDING')
const reviewingFeedback = ref(false)
const selectedReportId = ref(null)
const selectedReportPreview = ref(null)
const previewLoading = ref(false)
const expandedClasses = ref({})

const reportVisible = ref(false)
const selectedReport = ref(null)
const selectedReportSessionId = ref(null)
const downloadingReport = ref(false)
const reviewingReport = ref(false)
const reviewText = ref('')
const reviewFromDify = ref(true)
const reviewError = ref('')
const gradeScore = ref(null)
const gradeComment = ref('')
const aiReviewComment = ref('')
const gradeBand = ref('')
const reviewDimensions = ref([])
const gradingCompleted = ref(false)
const savingGrade = ref(false)

watch([gradeScore, gradeComment], () => {
  if (!previewLoading.value) rememberGradeDraft(selectedReportId.value)
})


const experimentOptions = computed(() => experiments.value)
const selectedExperiment = computed(() => experiments.value.find(item => item.code === selectedExpCode.value))
const standalone = computed(() => selectedExperiment.value?.simulation?.standalone === true)
const assignmentSteps = computed(() => Object.entries(selectedExperiment.value?.steps || {})
  .map(([id, step]) => ({ id, ...step })))

const currentExperimentName = computed(() =>
  experimentOptions.value.find((e) => e.code === selectedExpCode.value)?.name
    || classroom.value?.experimentName
    || selectedExpCode.value
    || '实验'
)

const classroomStudents = computed(() => {
  if (!standalone.value) return classroom.value?.students || []
  if (labAttempts.value == null || loadError.value) return []
  return studentResults(classroom.value?.students || [], labAttempts.value, selectedExpCode.value)
})
const overviewStudents = computed(() => studentsByClass.value.flatMap(group => group.students))

const finishedCount = computed(() => overviewStudents.value.filter((s) => s.status === 'FINISHED').length)

const studentsByClass = computed(() => {
  const groups = new Map()
  for (const s of classroomStudents.value) {
    const cls = s.studentClass || '未分班'
    if (!groups.has(cls)) groups.set(cls, [])
    groups.get(cls).push(s)
  }
  return [...groups].map(([name, rows]) => {
    const list = rows.filter(student => matchesStudent(student, overviewSearch.value)
      && (!progressFilter.value || student.latestStatus === progressFilter.value))
    return {
    name,
    students: list,
    activeCount: list.filter((s) => standalone.value ? s.latestStatus === 'active' : s.status === 'ACTIVE').length,
    finishedCount: list.filter((s) => standalone.value ? s.latestStatus === 'passed' : s.status === 'FINISHED').length,
    reportCount: standalone.value ? 0 : list.filter(student => overviewReportStatus(student).key !== 'missing').length,
    helpCount: list.reduce((sum, s) => sum + (s.helpCount || 0), 0),
    errorCount: list.reduce((sum, s) => sum + (s.errorPointCount || 0), 0)
    }
  }).filter(group => !overviewSearch.value || group.name.toLowerCase().includes(overviewSearch.value.toLowerCase()) || group.students.length)
})
const currentReports = computed(() =>
  reports.value.filter((r) => r.experimentCode === selectedExpCode.value)
)
function overviewReportStatus(student) {
  const report = currentReports.value.find(r => r.userId === student.userId && (r.studentClass || '未分班') === (student.studentClass || '未分班'))
  if (!(student.reportCompleted || report?.reportCompleted)) return { key: 'missing', label: '未提交' }
  return report?.gradingCompleted ? { key: 'graded', label: '已批阅' } : { key: 'submitted', label: '待批阅' }
}
const feedbackStudent = ref(null)
function showStudentFeedback(student) {
  selectedFeedbackId.value = null
  feedbackStudent.value = student
  feedbackFilter.value = 'PENDING'
  analysisPage.value = 'feedback'
}
watch(selectedExpCode, () => { feedbackStudent.value = null })
const currentFeedback = computed(() =>
  feedbackList.value.filter(f => f.experimentCode === selectedExpCode.value &&
    (!feedbackStudent.value || (f.userId === feedbackStudent.value.userId &&
      (f.studentClass || '未分班') === (feedbackStudent.value.studentClass || '未分班'))))
)

const selectedStudent = computed(() =>
  overviewStudents.value.find((s) => s.userId === selectedUserId.value && (!selectedStudentClass.value || s.studentClass === selectedStudentClass.value)) || null
)

const unprocessedCount = computed(() =>
  currentFeedback.value.filter((f) => !isFeedbackProcessed(f)).length
)
const helpfulReviewedCount = computed(() =>
  currentFeedback.value.filter((f) => isFeedbackProcessed(f) && f.rating === 'HELPFUL').length
)
const notHelpfulReviewedCount = computed(() =>
  currentFeedback.value.filter((f) => isFeedbackProcessed(f) && f.rating === 'NOT_HELPFUL').length
)

const feedbackEmptyHint = computed(() => {
  if (feedbackFilter.value === 'PENDING') return '暂无待审核的问答反馈。'
  if (feedbackFilter.value === 'HELPFUL') return '暂无教师判定为有帮助的问答。'
  return '暂无教师判定为无帮助的问答。'
})

const filteredFeedback = computed(() => {
  const list = currentFeedback.value.filter((f) => {
    if (feedbackFilter.value === 'PENDING') return !isFeedbackProcessed(f)
    return isFeedbackProcessed(f) && f.rating === feedbackFilter.value
  })
  return list.sort((a, b) => timeValue(b.createdAt) - timeValue(a.createdAt))
})

const selectedFeedbackDetail = computed(() =>
  currentFeedback.value.find((f) => f.id === selectedFeedbackId.value) || null
)

const sortedReports = computed(() =>
  [...currentReports.value].sort((a, b) =>
    timeValue(b.reportSubmittedAt) - timeValue(a.reportSubmittedAt)
  )
)

const reportsByClass = computed(() => {
  const reportMap = new Map()
  currentReports.value.forEach((r) => {
    const key = (r.userId || r.studentName)+'|'+(r.studentClass||'未分班')
    reportMap.set(key, r)
  })
  // Keep the report roster available even if the simulation service is unavailable.
  const roster = standalone.value && simulationError.value ? classroom.value?.students || [] : classroomStudents.value
  const allStudents = roster.filter(student => evaluationClasses.value.includes(student.studentClass || '未分班'))
  const classMap = new Map()
  allStudents.forEach((s) => {
    const cls = s.studentClass || '未分班'
    if (!classMap.has(cls)) {
      classMap.set(cls, { className: cls, students: [], submitted: 0, total: 0 })
    }
    const group = classMap.get(cls)
    const report = reportMap.get(s.userId+'|'+cls)
    const submitted = !!report?.reportCompleted
    group.students.push({
      ...s,
      report: report || null,
      simulation: standalone.value ? s.simulation : simulationResults.value.find(item => item.userId === s.userId && item.studentClass === cls) || null,
      submitted
    })
    group.total++
    if (submitted) group.submitted++
  })
  return [...classMap.values()]
})

const submittedReportCount = computed(() =>
  reportsByClass.value.reduce((n, g) => n + g.submitted, 0)
)

function toggleClassExpand(className) {
  expandedClasses.value = { ...expandedClasses.value, [className]: expandedClasses.value[className] === false }
}

const selectedReportItem = computed(() => {
  const fromList = sortedReports.value.find((r) => r.sessionId === selectedReportId.value)
  if (fromList) return { ...fromList, username: fromList.username || classroomStudents.value.find(s => s.userId === fromList.userId && s.studentClass === fromList.studentClass)?.username }
  for (const grp of reportsByClass.value) {
    for (const stu of grp.students) {
      const sid = stu.report?.sessionId || stu.sessionId
      if (sid && sid === selectedReportId.value) {
        return {
          ...stu.report,
          sessionId: sid,
          username: stu.username,
          studentName: stu.studentName,
          studentClass: stu.studentClass,
          experimentName: stu.experimentName || stu.report?.experimentName
        }
      }
    }
  }
  return null
})

watch(overviewStudents, (rows) => {
  if (!rows.some(student => student.userId === selectedUserId.value && student.studentClass === selectedStudentClass.value)) {
    selectedUserId.value = rows[0]?.userId || null
    selectedStudentClass.value = rows[0]?.studentClass || ''
  }
})

watch(filteredReportsByClass, (groups) => {
  const visibleReports = groups.flatMap(group => group.students).filter(student => student.submitted && student.report)
  if (!visibleReports.some(student => student.report.sessionId === selectedReportId.value)) {
    rememberGradeDraft(selectedReportId.value)
    selectedReportId.value = visibleReports[0]?.report.sessionId || null
  }
})

function onExperimentConfigSaved(config) {
  if (experiments.value.some(item => item.code === config.code)) experiments.value = experiments.value.map(item => item.code === config.code ? config : item)
  else experiments.value = [...experiments.value, config]
}

const navTabs = computed(() => [
  { key: 'experiments', label: '实验管理', color: '#6366f1', icon: 'M4 3h16v18H4zM8 7h8M8 12h8M8 17h5', badge: '' },
  {
    key: 'overview', label: '学情分析', color: '#6366f1',
    icon: 'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z',
    iconFill: 'M3 13h8V3H3v10zm10 8h8V11h-8v10z',
    badge: ''
  },
  {
    key: 'students', label: '学生管理', color: '#0ea5e9',
    icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
    iconFill: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1z',
    badge: ''
  },
  {
    key: 'camera', label: '课堂巡视', color: '#f59e0b',
    icon: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
    iconFill: 'M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
    badge: ''
  },
  {
    key: 'process', label: '过程考核', color: '#4f46e5',
    icon: 'M9 12l2 2 4-4M5 3h14v18H5z',
    iconFill: '', badge: ''
  },
  {
    key: 'report', label: '实验评价', color: '#6366f1',
    icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4',
    iconFill: 'M7 3a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2',
    badge: ''
  }
])

watch(activeTab, (tab) => {
  if (tab !== 'report') reportImmersive.value = false
  if (standalone.value && !loading.value && ['overview', 'report'].includes(tab)) refresh()
})

watch(
  () => selectedReportItem.value?.sessionId,
  (sid) => loadPreviewReport(sid),
  { immediate: false }
)

onMounted(() => {
  loadInitial()
})

async function loadInitial() {
  loading.value = true;loadError.value=''
  try {
    const [expRes, studentRes] = await Promise.all([
      experimentApi.list(),
      teacherApi.students()
    ])
    experiments.value = expRes.data || []
    students.value = studentRes.data || []
    const saved = route.query.exp || localStorage.getItem(CURRENT_EXP_KEY)
    selectedExpCode.value = experimentOptions.value.some((e) => e.code === saved)
      ? saved
      : experimentOptions.value[0]?.code || ''
    await loadExperimentData()
  } catch(e) {loadError.value=e.response?.data?.message||'教学数据加载失败，请重试'} finally {
    loading.value = false
    loadedOnce.value = true
  }
}

async function loadExperimentData() {
  const sequence=++teachingLoadSequence
  const code = selectedExpCode.value
  if (!code) return
  const scope = { experimentCode: code }
  simulationError.value = ''
  // All experiments share the evaluation roster and report workflow.
  loadFeedback(scope, sequence)
  if (!standalone.value) loadSimulationResults(code, sequence)
  const [overviewRes, classroomRes, reportRes, contextRes] = await Promise.all([
    teacherApi.overview(),
    teacherApi.classroom(scope),
    teacherApi.reports(scope),
    teacherApi.teachingContext(code),
    standalone.value ? loadLabAttempts(scope, sequence) : null
  ])
  if(sequence!==teachingLoadSequence)return
  overview.value = overviewRes.data
  evaluationClasses.value = contextRes.data.classes || []
  classroom.value = classroomRes.data
  reports.value = reportRes.data || []
  if (!standalone.value || !selectedStudent.value) {
    selectedUserId.value = overviewStudents.value[0]?.userId || null
    selectedStudentClass.value = overviewStudents.value[0]?.studentClass || ''
  }
  const visibleIds = reportNavigation.value
  if (!visibleIds.includes(selectedReportId.value)) selectedReportId.value = visibleIds[0] || null
  await loadPreviewReport(selectedReportId.value)
}

async function loadFeedback(scope, sequence) {
  feedbackError.value = ''
  try {
    const { data } = await teacherApi.feedback(scope)
    if (sequence === teachingLoadSequence) feedbackList.value = data || []
  } catch {
    if (sequence === teachingLoadSequence) feedbackError.value = '问答反馈加载失败'
  }
}

async function loadLabAttempts(scope, sequence) {
  try {
    const { data } = await teacherApi.physicsLabAttempts(scope)
    if (sequence !== teachingLoadSequence) return
    if (!Array.isArray(data)) throw new Error()
    labAttempts.value = data
  } catch (e) {
    if (sequence !== teachingLoadSequence) return
    labAttempts.value = null
    simulationError.value = e.response?.data?.message || '仿真记录加载失败，请刷新重试'
  }
}

async function loadSimulationResults(code, sequence) {
  try {
    const { data } = await teacherApi.simulationResults({ experimentCode: code })
    if (sequence !== teachingLoadSequence || code !== selectedExpCode.value) return
    simulationResults.value = data || []
    simulationError.value = ''
  } catch (e) {
    if (sequence !== teachingLoadSequence || code !== selectedExpCode.value) return
    simulationResults.value = []
    simulationError.value = '仿真预习结果读取失败，请刷新重试。'
  }
}

function clearTeachingData() {
  rememberGradeDraft(selectedReportId.value)
  previewSequence++
  simulationResults.value = []; simulationRow.value = null; simulationError.value = ''
  labAttempts.value = null; progressFilter.value = ''
  classroom.value = null; reports.value = []; feedbackList.value = []; feedbackError.value = ''; overview.value = null
  selectedUserId.value = null; selectedStudentClass.value = ''; selectedFeedbackId.value = null
  selectedReportId.value = null; selectedReportPreview.value = null; reportClassFilter.value = ''
  selectedReport.value = null; selectedReportSessionId.value = null; reportVisible.value = false
}

async function onTeachingClassChange(name) {
  if (contextBusy.value || contextLoading.value || reportBusy.value) return
  const code = selectedExpCode.value
  contextBusy.value = true; contextError.value = ''; selectedClass.value = ''
  try {
    await teacherApi.selectTeachingClass(code, name)
    if (code === selectedExpCode.value) await loadTeachingContext()
  } catch (e) { contextError.value = e.response?.data?.message || '教学班切换失败，请重试' }
  finally { contextBusy.value = false }
}

async function loadTeachingContext() {
  const run = ++contextSequence, code = selectedExpCode.value
  selectedClass.value = ''; teachingClasses.value = []; contextError.value = ''
  contextLoading.value = true
  try {
    if (!code) return
    const { data } = await teacherApi.teachingContext(code)
    if (run !== contextSequence || code !== selectedExpCode.value) return
    teachingClasses.value = data.classes || []; selectedClass.value = data.className || ''
  } catch (e) { if (run === contextSequence) contextError.value = e.response?.data?.message || '教学班加载失败，请重试' }
  finally { if (run === contextSequence) contextLoading.value = false }
}
watch(selectedExpCode, loadTeachingContext)
watch(activeTab, tab => { if (tab === 'process') loadTeachingContext() })
onUnmounted(() => { contextSequence++; teachingLoadSequence++; previewSequence++ })

async function refresh() {
  loading.value = true;loadError.value=''
  const code = selectedExpCode.value
  try {
    const { data } = await teacherApi.students()
    if (code !== selectedExpCode.value) return
    students.value = data || []
    await loadExperimentData()
  } catch (e) {
    if (code === selectedExpCode.value) loadError.value = e.response?.data?.message || '教学数据加载失败，请重试'
  } finally {
    if (code === selectedExpCode.value) loading.value = false
  }
}

function openSimulation(code, tab) {
  if (contextBusy.value || reportBusy.value) return
  if (selectedExpCode.value !== code) onExperimentChange(code)
  activeTab.value = tab
}

async function onExperimentChange(code) {
  if (contextBusy.value || reportBusy.value) return
  if (code) selectedExpCode.value = code
  loadError.value = ''
  reviewStudentId.value = null; exportError.value = ''; evaluationClasses.value = []
  reportPage.value = 'list'
  localStorage.setItem(CURRENT_EXP_KEY, selectedExpCode.value)
  rememberGradeDraft(selectedReportId.value)
  reportClassFilter.value = ''
  selectedUserId.value = null
  selectedReportId.value = null
  selectedReportPreview.value = null
  clearTeachingData()
  loading.value = true
  try {
    await loadExperimentData()
  } catch (e) { if (code === selectedExpCode.value) loadError.value = e.response?.data?.message || '教学数据加载失败，请重试'
  } finally {
    if (code === selectedExpCode.value) loading.value = false
  }
}

function selectReportItem(sessionId) {
  if (reviewStudentId.value != null && sessionId !== reviewStudentId.value) return
  if (reportBusy.value || sessionId === selectedReportId.value || !sessionId) return
  rememberGradeDraft(selectedReportId.value)
  selectedReportId.value = sessionId
}

async function loadPreviewReport(sessionId) {
  const sequence=++previewSequence
  reportActiveSection.value = 'purpose'
  selectedReportPreview.value = null
  if (!sessionId) {
    selectedReportPreview.value = null
    resetGradePanel()
    previewLoading.value = false
    return
  }
  previewLoading.value = true
  resetGradePanel()
  try {
    const { data } = await teacherApi.report(sessionId)
    if(sequence!==previewSequence)return
    selectedReportPreview.value = data
    applyGradeFromReport(data)
    const draft = gradeDrafts.value[sessionId]
    if (draft) { gradeScore.value = draft.score; gradeComment.value = draft.comment }
  } catch {
    if(sequence!==previewSequence)return
    selectedReportPreview.value = null
    resetGradePanel()
  } finally {
    if(sequence===previewSequence)previewLoading.value = false
  }
}

function resetGradePanel() {
  gradeScore.value = null
  gradeComment.value = ''
  aiReviewComment.value = ''
  aiReviewScore.value = null
  gradeBaseline.value = { score: null, comment: '' }
  gradeBand.value = ''
  reviewDimensions.value = []
  gradingCompleted.value = false
  reviewText.value = ''
  reviewError.value = ''
  reviewFromDify.value = true
}

function applyGradeFromReport(data) {
  if (!data) {
    resetGradePanel()
    return
  }
  const json = data.aiReviewJson && typeof data.aiReviewJson === 'object' ? data.aiReviewJson : {}
  const savedScore = data.teacherScore ?? data.aiReviewScore ?? json.score
  gradeScore.value = savedScore == null || savedScore === '' ? null : Number(savedScore)
  aiReviewScore.value = data.aiReviewScore ?? json.score ?? null
  aiReviewComment.value = data.aiReviewComment || json.comment || ''
  gradeComment.value = data.teacherComment ?? aiReviewComment.value
  gradeBaseline.value = { score: gradeScore.value, comment: gradeComment.value }
  gradeBand.value = json.gradeBand || ''
  reviewDimensions.value = Array.isArray(json.dimensions) ? json.dimensions : []
  gradingCompleted.value = !!data.gradingCompleted
  reviewText.value = aiReviewComment.value
  reviewError.value = ''
  reviewFromDify.value = data.aiReviewScore != null || !!aiReviewComment.value
}

async function openReport(sessionId) {
  if (!sessionId) return
  const { data } = await teacherApi.report(sessionId)
  selectedReport.value = data
  selectedReportSessionId.value = sessionId
  reportVisible.value = true
}

function closeReport() {
  reportVisible.value = false
}

function applyReviewResponse(data) {
  reviewText.value = data?.text || '未返回预评内容'
  reviewFromDify.value = data?.fromDify !== false
  const payload = data?.data && typeof data.data === 'object' ? data.data : {}
  const score = data?.score ?? payload.score
  aiReviewScore.value = score == null || score === '' ? null : Number(score)
  aiReviewComment.value = data?.comment || payload.comment || ''
  if (!aiReviewComment.value) {
    const raw = String(data?.text || '').trim()
    if (raw && !raw.startsWith('{') && !raw.startsWith('```')) {
      aiReviewComment.value = raw
    }
  }
  gradeBand.value = data?.gradeBand || payload.gradeBand || ''
  reviewDimensions.value = Array.isArray(payload.dimensions) ? payload.dimensions : []
}

async function runAiReviewInPlace() {
  if (selectedReportItem.value?.sessionId) {
    selectedReportSessionId.value = selectedReportItem.value.sessionId
  }
  await runAiReview()
}

async function runAiReview() {
  const sessionId = reportVisible.value ? selectedReportSessionId.value : selectedReportId.value
  if (!sessionId || reviewingReport.value || savingGrade.value || previewLoading.value) return
  selectedReportSessionId.value = sessionId
  reviewingReport.value = true
  reviewError.value = ''
  try {
    const { data } = await teacherApi.reviewReport(sessionId)
    if (sessionId !== (reportVisible.value ? selectedReportSessionId.value : selectedReportId.value)) return
    applyReviewResponse(data)
    reports.value = reports.value.map(report => report.sessionId === sessionId
      ? { ...report, aiReviewScore: aiReviewScore.value, aiReviewComment: aiReviewComment.value }
      : report)
  } catch (e) {
    if (sessionId !== (reportVisible.value ? selectedReportSessionId.value : selectedReportId.value)) return
    reviewError.value = e.response?.data?.message || e.message || 'AI 预评失败'
  } finally {
    reviewingReport.value = false
  }
}

async function finishGrade() {
  const sessionId = selectedReportId.value || selectedReportSessionId.value
  if (!sessionId || savingGrade.value || reviewingReport.value || previewLoading.value || gradeScore.value == null || !Number.isFinite(Number(gradeScore.value)) || Number(gradeScore.value) < 0 || Number(gradeScore.value) > 100) return
  savingGrade.value = true
  reviewError.value = ''
  try {
    const { data } = await teacherApi.completeGrade(sessionId, {
      score: Number(gradeScore.value),
      comment: gradeComment.value || ''
    })
    if (sessionId === selectedReportId.value) {
      selectedReportPreview.value = data
      applyGradeFromReport(data)
      gradingCompleted.value = true
    }
    delete gradeDrafts.value[sessionId]
    await loadExperimentData()
  } catch (e) {
    reviewError.value = e.response?.data?.message || e.message || '保存成绩失败'
  } finally {
    savingGrade.value = false
  }
}

async function downloadReport(sessionId, experimentName) {
  try {
  const report = reports.value.find(item => item.sessionId === sessionId)
  const { data } = report?.reportFileName ? await teacherApi.reportFile(sessionId) : await teacherApi.reportDocx(sessionId)
  const blob = report?.reportFileName ? data : new Blob([data], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = report?.reportFileName || `实验报告-${experimentName || currentExperimentName.value || '实验'}.docx`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch { loadError.value = '报告下载失败，请重试' }
}

async function downloadSelectedReport() {
  if (!selectedReportSessionId.value) return
  downloadingReport.value = true
  try {
    await downloadReport(selectedReportSessionId.value, selectedReport.value?.experimentName)
  } finally {
    downloadingReport.value = false
  }
}

async function reviewFeedback(feedbackId, rating) {
  if (!feedbackId || reviewingFeedback.value) return
  reviewingFeedback.value = true
  try {
    await teacherApi.markFeedbackProcessed(feedbackId, { rating })
    selectedFeedbackId.value = null
    feedbackFilter.value = rating
    await loadExperimentData()
  } finally {
    reviewingFeedback.value = false
  }
}

function priorityLabel(p) {
  return { high: '高', medium: '中', normal: '低' }[p] || '低'
}

function timeValue(value) {
  const d = new Date(value || 0)
  return Number.isNaN(d.getTime()) ? 0 : d.getTime()
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return d.toLocaleString('zh-CN', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
  })
}

function isFeedbackProcessed(item) {
  return item?.processed === true || item?.processed === 1 || item?.processed === 'true'
}

function ratingLabel(rating) {
  if (rating === 'HELPFUL') return '有帮助'
  if (rating === 'NOT_HELPFUL') return '无帮助'
  return '—'
}

function studentRatingOf(item) {
  return item?.studentRating || item?.rating || ''
}

function plainText(text) {
  return String(text || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*`_\-]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function replyPreview(text) {
  return plainText(text).replace(/\s+/g, ' ').trim()
}

function logout() {
  auth.logout()
  router.replace('/login')
}
const { page: overviewPage, pageSize: overviewSize, total: overviewTotal, items: overviewItems } = usePagination(overviewStudents, [overviewSearch, progressFilter, selectedExpCode, selectedClass])
watch(overviewItems, items => {
  if (standalone.value && items.length && !items.includes(selectedStudent.value)) selectClassStudent(items[0])
})
const { page: feedbackPage, pageSize: feedbackSize, total: feedbackTotal, items: feedbackItems } = usePagination(filteredFeedback, [feedbackFilter, feedbackStudent, selectedExpCode, selectedClass])
const overviewGroups = computed(() => {
  const keys = new Set(overviewItems.value.map(s => `${s.studentClass}|${s.userId}`))
  return studentsByClass.value.map(group => ({ ...group, totalStudents: group.students.length, students: group.students.filter(s => keys.has(`${s.studentClass}|${s.userId}`)) })).filter(group => group.students.length)
})
const reviewRows = computed(() => filteredReportsByClass.value.flatMap(group => group.students))
const { page: reviewPage, pageSize: reviewSize, total: reviewTotal, items: reviewItems } = usePagination(reviewRows, [reportSearch, reportClassFilter, reportStateFilter, selectedExpCode])
const reviewGroups = computed(() => {
  const keys = new Set(reviewItems.value.map(s => `${s.studentClass}|${s.userId}`))
  return filteredReportsByClass.value.map(group => ({ ...group, totalStudents: group.students.length, students: group.students.filter(s => keys.has(`${s.studentClass}|${s.userId}`)) })).filter(group => group.students.length)
})
watch(selectedReportId, id => {
  const index = reviewRows.value.findIndex(row => row.report?.sessionId === id)
  if (index >= 0) reviewPage.value = Math.floor(index / reviewSize.value) + 1
})
</script>

<style scoped>
:global(#app:has(.teacher-terminal)) { background-image:none }
.teacher-terminal {
  --line:#e4e9f1;
  --ink:#1b2a40;
  --muted:#53647b;
  --primary:#4f46e5;
  height:100vh;
  height:100dvh;
  display:flex;
  flex-direction:column;
  overflow:hidden;
  background:white;
  color:var(--ink);
  font-size:14px;
  font-variant-numeric:tabular-nums;
}
button { min-height:36px; cursor:pointer }
button:disabled { cursor:default; color:#8794a5 }
:where(button,input,select):focus-visible { outline:2px solid #818cf8; outline-offset:-2px }
input,select { min-width:0; height:36px; padding:0 10px; border:1px solid #d7dfea; border-radius:6px; background:white; color:var(--ink) }
.terminal-head,.experiment-context,.overview-toolbar,.report-workspace-toolbar,.fb-detail-top,.rd-head {
  display:flex; align-items:center; gap:14px; padding:9px 20px; border-bottom:1px solid var(--line); flex-shrink:0;
}
.terminal-head { display:grid; grid-template-columns:auto minmax(0,1fr) auto; gap:24px; padding-block:0 }
.head-left img { height:29px; max-width:130px; object-fit:contain }
.head-right { display:flex; align-items:center; gap:10px; grid-column:3; grid-row:1 }
.user-avatar { color:white; display:grid; place-items:center; width:28px; height:28px; border-radius:50% }
.user-name { max-width:120px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
.user-sep { height:16px; width:1px; background:var(--line) }
.logout-link,.fb-detail-time,.overview-summary,.detail-class,.learn-identity,.fb-col-time,.fb-col-step,.fb-detail-student span { color:var(--muted) }
.terminal-nav,.analysis-menu,.fb-tabs,.report-status-tabs,.report-section-nav {
  display:flex; min-width:0; gap:14px; overflow-x:auto; align-items:stretch; scrollbar-width:thin;
}
.terminal-nav { justify-content:safe center; grid-column:2; grid-row:1; gap:clamp(10px,1.8vw,32px) }
.nav-tab,.analysis-menu button,.fb-tab,.report-status-tabs button,.report-section-nav button {
  display:flex; align-items:center; justify-content:center; gap:6px; flex:none; border-bottom:2px solid transparent;
  color:var(--muted); white-space:nowrap;
}
.nav-tab { height:54px; padding-inline:3px }
.tab-icon { width:19px; height:19px }
.nav-tab.active,.fb-tab.active,.report-status-tabs button.active,.report-section-nav button.active { color:var(--primary); border-bottom-color:currentColor; font-weight:600 }
.nav-tab:hover,.analysis-menu button:hover,.fb-tab:hover,.report-status-tabs button:hover,.report-section-nav button:hover,.logout-link:hover { color:var(--primary) }
.analysis-menu { margin-left:auto; gap:6px }
.analysis-menu button { padding:0 12px; border:0; border-radius:6px }
.analysis-menu button.active { background:#eef2ff; color:#4338ca; font-weight:600 }
.experiment-context { color:var(--muted); flex-wrap:wrap; gap:8px 12px }
.experiment-context :deep(.exp-select-trigger) { max-width:min(460px,calc(100vw - 108px)); min-height:36px; border-radius:6px; background:white; border:1px solid #d7dfea }
.experiment-context :deep(.exp-select-name) { max-width:none; color:var(--ink); font-size:14px; font-weight:500 }
.teaching-class-label { display:flex; gap:10px; align-items:center; min-width:0 }
.teaching-class-label select { min-width:min(180px,50vw); max-width:58vw }
.teacher-load-error { background:#fff1f2; color:#a61c37; padding:6px 20px }
.teacher-load-error button,.empty-state button { color:var(--primary); margin-left:8px; text-decoration:underline }
.terminal-state,.empty-state,.class-empty { padding:40px 16px; color:var(--muted); text-align:center }
.terminal-content,.analysis-shell,.analysis-content,.tab-panel,.student-grid-section,.report-list-section,.report-detail-section {
  display:flex; flex-direction:column; min-height:0; min-width:0; flex:1; overflow:hidden;
}
.tab-panel { height:100% }
.terminal-content :deep(.list-pagination:not(.compact)) { padding:8px 16px; border-color:var(--line); font-size:13px; color:var(--muted) }
.terminal-content :deep(.list-pagination :is(button,select)) { min-height:36px }

/* 学情总览 */
.overview-toolbar,.overview-summary,.class-group-header,.class-stats,.detail-header,.detail-quick-actions,.tag-list { display:flex; gap:12px; align-items:center; flex-wrap:wrap }
.class-search { width:min(300px,100%) }
.overview-summary { margin-left:auto; gap:10px }
.sep { color:#a5afbe }
.overview-body { flex:1; min-height:0; display:flex }
.class-list,.report-class-list,.rd-body,.fb-list-wrap,.fb-detail-body { flex:1; min-height:0; overflow:auto }
.class-group-header { width:100%; min-height:42px; padding:8px 18px; text-align:left; background:#f6f8fb; border-bottom:1px solid var(--line); gap:8px }
.class-group-header:hover { background:#eff3f9 }
.class-name { font-weight:600; overflow-wrap:anywhere }
.class-stats { font-size:13px; color:var(--muted); margin-left:auto }
.active-chip,.report-badge.submitted,.report-status-badge.waiting,.state-pill.active { color:#a46009 }
.done-chip,.ok-text,.report-badge.graded,.state-pill.done,.fb-badge--ok,.report-status-badge.graded { color:#087458 }
.chevron { width:16px; height:16px; color:var(--muted) }
.expanded .chevron { transform:rotate(90deg) }
.learn-table { min-width:650px }
.lab-filters button { color:var(--primary); padding-inline:6px }
.lab-state { color:var(--muted); white-space:nowrap }
.lab-state.passed { color:#047857 }
.lab-state.failed,.lab-state.ended { color:#92400e }
@media(min-width:601px) {
  .physics-view .learn-columns,.physics-view .learn-card {
    grid-template-columns:minmax(112px,1fr) minmax(148px,1.4fr) 70px 76px 64px 64px;
  }
}
.learn-columns,.learn-card {
  display:grid; grid-template-columns:minmax(120px,1.25fr) minmax(140px,2fr) 70px 68px 56px 56px 74px;
  align-items:center; gap:8px; text-align:left; width:100%; padding:9px 20px; border-bottom:1px solid var(--line);
}
.learn-columns { color:var(--muted); font-size:13px }
.learn-card:hover,.fb-list-row:hover,.student-report-row:hover:not(:disabled) { background:#f7f9ff }
.learn-card--active,.student-report-row.active { background:#eef2ff; box-shadow:inset 3px 0 var(--primary) }
.learn-card>span { min-width:0; overflow-wrap:anywhere }
.learn-identity,.report-student-id,.report-submission-time,.rd-head p { display:block; font-size:13px; color:var(--muted) }
.detail-panel { width:clamp(264px,23vw,356px); overflow:auto; padding:18px; border-left:1px solid var(--line); overflow-wrap:anywhere }
.detail-header { align-items:flex-start; justify-content:space-between }
.detail-header h2,.rd-head h2 { font-size:17px; font-weight:600 }
.detail-class { margin-top:4px }
.state-pill,.report-badge.missing { color:var(--muted) }
.detail-stats { margin:14px 0; display:grid; grid-template-columns:1fr 1fr; border-block:1px solid var(--line); gap:12px; padding:14px 0 }
.detail-stats span { display:block; color:var(--muted); font-size:13px }
.detail-section h3 { font-weight:600 }
.tag-list { margin-top:8px; gap:6px }
.tag-item { padding:3px 7px; background:#f3f5f9; border-radius:4px }
.detail-quick-actions { margin-top:18px; gap:8px }
.detail-quick-actions button,.workspace-actions>button,.report-pagination button,.rd-actions>button,.back-btn,.fb-process-btn {
  border:1px solid #d7dfea; background:white; padding:0 10px; border-radius:6px; white-space:nowrap;
}
.detail-quick-actions button:hover,.workspace-actions button:hover:not(:disabled),.rd-actions button:hover,.back-btn:hover,.workspace-actions button[aria-pressed=true] { background:#eef2ff; color:var(--primary) }

/* 问答反馈 */
.fb-tabs { align-items:center; padding:4px 20px 0; border-bottom:1px solid var(--line); flex-shrink:0 }
.fb-tab { min-height:44px }
.feedback-student { display:flex; align-items:center; gap:10px; white-space:nowrap }
.feedback-student button { color:var(--primary) }
.fb-list-head,.fb-list-row { display:grid; grid-template-columns:130px 42px minmax(140px,1fr) minmax(160px,1.3fr) 150px 126px; gap:14px; align-items:center; min-width:878px; padding:13px 20px; width:100%; border-bottom:1px solid var(--line); text-align:left }
.fb-list-head { color:var(--muted); background:#f6f8fb; position:sticky; top:0; font-weight:600 }
.fb-list-row>span { text-overflow:ellipsis; white-space:nowrap; overflow:hidden }
.fb-list-row .fb-col-student { white-space:normal; overflow-wrap:anywhere }
.fb-badge--pending { color:#a46009 }
.fb-badge--bad { color:#b42318 }
.fb-detail-top,.fb-detail-student { justify-content:space-between; flex-wrap:wrap }
.fb-detail-body { width:min(100%,980px); align-self:center; padding:20px }
.fb-detail-student { display:flex; gap:12px }
.fb-student-mark { margin-top:8px; color:var(--muted) }
.fb-detail-block { margin-top:18px; border-top:1px solid var(--line); padding-top:15px }
.fb-detail-role { font-weight:600 }
.fb-detail-block p { margin-top:6px; line-height:1.8; white-space:pre-wrap; overflow-wrap:anywhere }
.fb-review-actions { display:flex; justify-content:flex-end; gap:10px; padding-top:18px }
.fb-process-btn--ok,.fb-process-btn--ok:disabled { background:var(--primary); color:white; border-color:var(--primary) }
.fb-process-btn.current { outline:2px solid #818cf8; outline-offset:2px }

/* 报告、名单与评分 */
.report-workspace.immersive { position:fixed; inset:0; z-index:60; background:white; height:100dvh }
.report-workspace-toolbar { flex-wrap:wrap; gap:8px 16px }
.report-workspace-toolbar>button { color:var(--primary) }
.workspace-actions,.report-pagination,.rd-actions,.rd-head { display:flex; align-items:center; gap:8px; flex-wrap:wrap }
.workspace-actions { margin-left:auto }
.report-layout { min-height:0; flex:1; display:grid; grid-template-columns:clamp(276px,21vw,340px) minmax(0,1fr) clamp(310px,27vw,430px) }
.single-review .report-layout { grid-template-columns:minmax(0,1fr) clamp(320px,31vw,470px); width:min(1480px,100%); margin:auto }
.report-list-section { border-right:1px solid var(--line) }
.report-status-tabs { gap:12px; padding-inline:12px; border-bottom:1px solid var(--line); flex-shrink:0 }
.report-status-tabs button { font-size:13px; gap:3px; min-height:44px }
.report-list-filters { display:grid; grid-template-columns:1.35fr 1fr; padding:10px; gap:6px }
.report-list-filters input { grid-column:1/-1 }
.report-list-filters select:first-of-type { grid-column:1/-1 }
.student-report-row { display:flex; flex-direction:column; width:100%; text-align:left; padding:10px 14px; gap:4px; border-bottom:1px solid var(--line); overflow-wrap:anywhere }
.report-student-heading,.report-student-scores { display:flex; justify-content:space-between; width:100%; gap:8px }
.report-student-scores { color:var(--muted); font-size:13px }
.report-status-badge { white-space:nowrap }
.compact-list .report-submission-time,.compact-list .report-student-scores { display:none }
.rd-head { justify-content:space-between; padding:10px 16px }
.rd-head h2 { overflow-wrap:anywhere }
.rd-actions :deep(button) { font-size:14px; min-height:36px }
.report-section-nav { flex-shrink:0; padding-inline:16px; border-bottom:1px solid var(--line) }
.report-section-nav button { min-height:40px; font-size:13px }
.rd-body { padding:16px }
.rd-body :deep(.report-doc.compact) { max-width:none; border:0; padding:0; border-radius:0 }
.report-grade-empty { border-left:1px solid var(--line) }
@media(max-width:1080px) {
  .tab-icon { display:none }
  .terminal-head { gap:16px }
  .report-workspace { overflow-y:auto }
  .report-layout { flex:none; grid-template-columns:260px minmax(0,1fr); align-items:start }
  .report-list-section { grid-row:span 2; height:max(460px,calc(100dvh - 164px)); position:sticky; top:0 }
  .report-detail-section { height:70dvh; min-height:440px }
  .single-review .report-detail-section { height:auto; align-self:stretch }
  .single-review .report-layout { flex:1; align-items:stretch }
  .report-layout :deep(.grade-panel) { border-top:1px solid var(--line) }
}
@media(max-width:900px) {
  .overview-body { flex-direction:column; overflow:auto }
  .student-grid-section { flex:none; min-height:280px; height:55dvh }
  .detail-panel { width:100%; overflow:visible; border:0; border-top:1px solid var(--line) }
  .overview-summary { margin-left:0; font-size:13px; gap:6px }
  .terminal-head { gap:10px }
  .user-avatar,.user-sep { display:none }
  .user-name { max-width:74px }
  .head-left img { max-width:96px }
}
@media(max-width:768px) {
  .terminal-head { grid-template-columns:1fr auto; padding:6px 12px 0; gap:0 10px }
  .terminal-nav { grid-area:2/1/3/-1; justify-content:flex-start; gap:16px }
  .nav-tab { height:42px; padding:0 }
  .head-right { grid-column:2 }
  .experiment-context,.overview-toolbar,.fb-tabs,.report-workspace-toolbar { gap:8px; padding:6px 12px }
  .analysis-menu { margin-left:0; gap:0 }
  .overview-toolbar { align-items:flex-start }
  .overview-summary { overflow-x:auto; flex-wrap:nowrap; max-width:100%; white-space:nowrap }
  .report-layout,.single-review .report-layout { display:flex; flex-direction:column; align-items:stretch; flex:none }
  .report-list-section { position:static; flex:none; height:385px; border-bottom:1px solid var(--line) }
  .report-detail-section,.single-review .report-detail-section { flex:none; height:64dvh }
  .workspace-actions { margin:0 }
  .rd-actions :deep(.record-actions) { flex-wrap:wrap }
  .report-workspace-toolbar>span { display:none }
  .fb-list-head { display:none }
  .fb-list-row { grid-template-columns:1fr auto auto; min-width:0; gap:6px; padding:12px }
  .fb-col-question,.fb-col-reply { grid-column:1/-1 }
  .fb-col-time { grid-column:1/3 }
  .fb-list-row .fb-col-status { grid-area:1/3 }
  .fb-col-step::before { content:'步骤 ' }
  .fb-col-reply { color:var(--muted) }
}
@media(max-width:600px) {
  .analysis-menu { width:100% }
  .analysis-menu button { flex:1; padding-inline:6px }
  .learn-table { min-width:0 }
  .learn-columns { display:none }
  .learn-card { grid-template-columns:1fr 1fr auto; gap:5px 12px; padding:10px 14px }
  .physics-view .overview-toolbar { align-items:center; flex-wrap:nowrap }
  .physics-view .class-search { flex:1; min-width:0 }
  .physics-view .lab-filters { flex:none }
  .physics-view .learn-card { grid-template-columns:1fr 1fr auto }
  .lab-row-progress { grid-column:1/-1; grid-row:2 }
  .lab-state { grid-area:1/2 }
  .lab-time { grid-area:1/3 }
  .lab-count::before { content:'测量 ' }
  .lab-violations::before { content:'违规 ' }
  .learn-card .learn-step { grid-column:1/-1; grid-row:2 }
  .learn-card .learn-status { grid-area:1/2 }
  .learn-card .report-badge { grid-area:1/3 }
  .learn-card .learn-help::before { content:'求助 ' }
  .learn-card .learn-errors::before { content:'纠错 ' }
  .class-group-header { flex-wrap:wrap; padding:9px 12px }
  .class-stats { gap:6px }
}
@media(max-height:540px) {
  .terminal-content { overflow:auto }
  .terminal-content>.tab-panel,.analysis-shell,.terminal-content :deep(.report-table-page) { flex:none; height:550px }
  .terminal-content>.report-workspace.immersive { height:100dvh }
}
</style>
