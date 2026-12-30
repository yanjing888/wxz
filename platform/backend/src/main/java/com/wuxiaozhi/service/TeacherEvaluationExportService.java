package com.wuxiaozhi.service;

import com.wuxiaozhi.dto.*;
import com.wuxiaozhi.entity.User;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import java.io.*;
import java.nio.file.*;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.zip.*;

@Service
public class TeacherEvaluationExportService {
    private final TeacherService teachers;
    private final TeacherTeachingContextService contexts;
    private final ReportAttachmentService attachments;
    private final ExperimentConfigService experiments;
    private final PhysicsLabService simulations;

    public TeacherEvaluationExportService(TeacherService teachers, TeacherTeachingContextService contexts,
                                          ReportAttachmentService attachments, ExperimentConfigService experiments,
                                          PhysicsLabService simulations) {
        this.experiments = experiments;
        this.simulations = simulations;
        this.teachers = teachers; this.contexts = contexts; this.attachments = attachments;
    }
    private List<TeacherReportItemDto> reports(User teacher, String code) {
        var classes = contexts.assignedClasses(teacher, code);
        return teachers.listReports(teacher, code).stream().filter(row -> classes.contains(row.getStudentClass())).toList();
    }
    public byte[] grades(User teacher, String code) throws IOException {
        var classes = contexts.assignedClasses(teacher, code);
        var rows = teachers.classroom(teacher, code, null).getStudents().stream()
                .filter(row -> classes.contains(row.getStudentClass())).toList();
        var reports = reports(teacher, code);
        try (var book = new XSSFWorkbook(); var output = new ByteArrayOutputStream()) {
            var sheet = book.createSheet("实验评价");
            String[] headers = {"姓名", "学号", "班级", "实验", "开始时间", "报告提交时间", "实验用时（分钟）", "实验报告得分", "AI得分", "过程考核总分", "状态"};
            var head = sheet.createRow(0);
            var style = book.createCellStyle(); style.setFillForegroundColor(IndexedColors.LIGHT_CORNFLOWER_BLUE.getIndex()); style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            var font = book.createFont(); font.setBold(true); style.setFont(font);
            for (int column = 0; column < headers.length; column++) { var cell = head.createCell(column); cell.setCellValue(headers[column]); cell.setCellStyle(style); sheet.setColumnWidth(column, (column == 3 ? 38 : column == 4 || column == 5 ? 23 : 18) * 256); }
            for (var student : rows) {
                var report = reports.stream().filter(r -> r.getUserId().equals(student.getUserId()) && Objects.equals(r.getStudentClass(), student.getStudentClass())).findFirst().orElse(null);
                boolean submitted = report != null && report.isReportCompleted();
                Object[] values = {student.getStudentName(), student.getUsername(), student.getStudentClass(), student.getExperimentName(), time(student.getStartTime()),
                        report == null ? "" : time(report.getReportSubmittedAt()), student.getSessionId() == null ? "" : student.getMinutesOnSession(),
                        report == null ? null : report.getTeacherScore(), report == null ? null : report.getAiReviewScore(),
                        report == null ? student.getProcessScore() : report.getProcessScore(), report != null && report.isGradingCompleted() ? "已批改" : submitted ? "待批改" : "未提交"};
                addRow(sheet, values);
            }
            sheet.createFreezePane(0, 1); sheet.setAutoFilter(new CellRangeAddress(0, sheet.getLastRowNum(), 0, headers.length - 1));
            if (experiments.getByCode(code).hasPhysicsLab()) {
                appendPrelab(book, style, rows, simulations.list(teacher, code, null));
            }
            book.write(output); return output.toByteArray();
        }
    }
    /** Export virtual attempts separately. They never substitute for a practical or report mark. */
    private void appendPrelab(XSSFWorkbook book, CellStyle style, List<TeacherClassroomStudentDto> students,
                              List<PhysicsLabService.Summary> attempts) {
        var summary = book.createSheet("仿真预习成绩");
        var history = book.createSheet("预习历次记录");
        addRow(summary, "实验", "教学班", "学号", "姓名", "预习结果", "预习得分", "计分记录", "提交时间", "尝试次数", "最近状态");
        addRow(history, "实验", "教学班", "学号", "姓名", "第几次", "状态", "得分", "是否计分", "完成步骤", "总步骤",
                "测量次数", "违规次数", "用时（秒）", "开始时间", "更新时间", "提交时间");
        record StudentKey(Long userId, String studentClass) {}
        var grouped = attempts.stream().collect(java.util.stream.Collectors.groupingBy(
                a -> new StudentKey(a.userId(), a.studentClass())));
        var order = Comparator.comparing(PhysicsLabService.Summary::passed).reversed()
                .thenComparing(PhysicsLabService.Summary::score, Comparator.reverseOrder())
                .thenComparingInt(PhysicsLabService.Summary::attemptNo);
        for (var student : students) {
            var cls = student.getStudentClass();
            var rows = grouped.getOrDefault(new StudentKey(student.getUserId(), cls), List.of()).stream()
                    .sorted(Comparator.comparingInt(PhysicsLabService.Summary::attemptNo).reversed()).toList();
            var best = rows.stream().filter(a -> a.score() != null && "SUBMITTED".equals(a.status().name()))
                    .min(order).orElse(null);
            addRow(summary, student.getExperimentName(), cls, student.getUsername(), student.getStudentName(),
                    best == null ? (rows.isEmpty() ? "未参加" : "未提交") : attemptState(best),
                    best == null ? null : best.score(), best == null ? null : best.attemptNo(),
                    best == null ? null : time(best.submittedAt()), rows.size(), rows.isEmpty() ? "未参加" : attemptState(rows.get(0)));
            for (var a : rows) {
                addRow(history, student.getExperimentName(), cls, student.getUsername(), student.getStudentName(),
                        a.attemptNo(), attemptState(a), a.score(), a.equals(best) ? "是" : "否",
                        a.completedSteps(), a.totalSteps(), a.recordCount(), a.violationCount(), a.durationSeconds(),
                        time(a.startedAt()), time(a.updatedAt()), time(a.submittedAt()));
            }
        }
        for (Sheet sheet : List.of(summary, history)) {
            var header = sheet.getRow(0);
            for (var cell : header) {
                cell.setCellStyle(style);
                sheet.setColumnWidth(cell.getColumnIndex(), (cell.getColumnIndex() == 0 ? 34 : 22) * 256);
            }
            sheet.createFreezePane(0, 1);
            sheet.setAutoFilter(new CellRangeAddress(0, sheet.getLastRowNum(), 0, header.getLastCellNum() - 1));
        }
    }

    private String attemptState(PhysicsLabService.Summary attempt) {
        return switch (attempt.status()) {
            case ACTIVE -> "进行中";
            case ENDED -> "已结束未提交";
            case SUBMITTED -> attempt.passed() ? "已通过" : "未通过";
        };
    }

    private void addRow(Sheet sheet, Object... values) {
        Row row = sheet.createRow(sheet.getPhysicalNumberOfRows());
        for (int i = 0; i < values.length; i++) {
            Cell cell = row.createCell(i);
            if (values[i] instanceof Number number) cell.setCellValue(number.doubleValue());
            else cell.setCellValue(Objects.toString(values[i], ""));
        }
    }

    public Path reportArchive(User teacher, String code) throws Exception {
        var reports = reports(teacher, code);
        if (reports.isEmpty()) throw new ResponseStatusException(HttpStatus.CONFLICT, "当前实验暂无已提交的报告");
        Path target = Files.createTempFile("wxz-reports-", ".zip");
        try {
            try (var zip = new ZipOutputStream(Files.newOutputStream(target), java.nio.charset.StandardCharsets.UTF_8)) {
                for (var report : reports) {
                    byte[] bytes; String name;
                    if (report.getReportFileName() != null) {
                        bytes = attachments.read(teachers.getSessionForTeacher(teacher, report.getSessionId())).getData(); name = report.getReportFileName();
                    } else { bytes = teachers.getReportDocx(teacher, report.getSessionId()); name = "实验报告.docx"; }
                    String path = safe(report.getStudentClass()) + "/" + safe(report.getStudentName()) + "_" + report.getUserId() + "_" + report.getSessionId() + "_" + safe(name);
                    zip.putNextEntry(new ZipEntry(path)); zip.write(bytes); zip.closeEntry();
                }
            }
            return target;
        } catch (Exception e) { Files.deleteIfExists(target); throw e; }
    }
    private String safe(String value) { return (value == null ? "未命名" : value).replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").replace("..", "_"); }
    private String time(LocalDateTime value) { return value == null ? "" : value.format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")); }
}
