package com.wuxiaozhi.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.wuxiaozhi.security.AuthSupport;
import com.wuxiaozhi.service.PhysicsLabService;
import com.wuxiaozhi.service.TeacherService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequiredArgsConstructor
public class PhysicsLabController {
    private static final String STUDENT = "/api/student/experiments/{code}/physics-lab";
    private static final String TEACHER = "/api/teacher/physics-lab";
    private final PhysicsLabService lab;
    private final TeacherService teachers;

    @GetMapping(STUDENT)
    public PhysicsLabService.History history(@PathVariable String code, Authentication auth) {
        return lab.history(AuthSupport.currentUserId(auth), code);
    }

    @PostMapping(STUDENT)
    public PhysicsLabService.Detail start(@PathVariable String code, Authentication auth) {
        return lab.start(AuthSupport.currentUserId(auth), code);
    }

    @PutMapping(STUDENT + "/{id}")
    public PhysicsLabService.Summary save(@PathVariable String code, @PathVariable String id,
                                          @RequestBody JsonNode body, Authentication auth) {
        return lab.save(AuthSupport.currentUserId(auth), code, id, body);
    }

    @GetMapping(TEACHER)
    public List<PhysicsLabService.Summary> list(@RequestParam String experimentCode,
                                               @RequestParam(required = false) String className, Authentication auth) {
        return lab.list(teachers.requireTeacher(AuthSupport.currentUserId(auth)), experimentCode, className);
    }

    @GetMapping(TEACHER + "/{id}")
    public PhysicsLabService.Detail detail(@PathVariable String id, Authentication auth) {
        return lab.teacherDetail(teachers.requireTeacher(AuthSupport.currentUserId(auth)), id);
    }
}
