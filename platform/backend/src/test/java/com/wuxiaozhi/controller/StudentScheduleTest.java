package com.wuxiaozhi.controller;

import com.wuxiaozhi.entity.StudentExperimentAssignment;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

class StudentScheduleTest {
    @Test void noDefaultOpeningAndExactServerTimeBoundary() {
        var start = LocalDateTime.of(2030, 9, 1, 8, 0);
        var task = new StudentExperimentAssignment();
        assertThat(task.isOpenAt(start.plusYears(1))).isFalse();
        task.scheduleStart(start);
        assertThat(task.isOpenAt(start.minusNanos(1))).isFalse();
        assertThat(task.isOpenAt(start)).isTrue();
        assertThat(task.isOpenAt(start.plusDays(1))).isTrue();
        task.scheduleStart(null);
        assertThat(task.isOpenAt(start.plusDays(1))).isFalse();
        task.setWaitForTeacher(null);
        assertThat(task.isOpenAt(start)).isTrue();
    }
}
