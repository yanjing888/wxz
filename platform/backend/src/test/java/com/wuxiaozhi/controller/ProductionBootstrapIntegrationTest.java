package com.wuxiaozhi.controller;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.wuxiaozhi.repository.UserRepository;
import com.wuxiaozhi.support.MySqlIntegrationTestSupport;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

@SpringBootTest
@TestPropertySource(properties = {
        "wuxiaozhi.test.database-id=production-bootstrap",
        "wuxiaozhi.auth.demo-users-enabled=false",
        "WXZ_ADMIN_USERNAME=release-admin",
        "WXZ_ADMIN_PASSWORD=release-unit-password",
        "wuxiaozhi.jwt.secret=production-bootstrap-test-secret-long-enough-for-hs256"
})
class ProductionBootstrapIntegrationTest extends MySqlIntegrationTestSupport {
    @Autowired UserRepository users;
    @Autowired Map<String, BaseMapper<?>> mappers;

    @Test
    void everyMapperCanReadItsMappedColumnsFromFreshSchema() {
        // Exercise generated SQL even for tables that are empty on first deployment.
        assertThat(mappers).hasSizeGreaterThanOrEqualTo(27);
        mappers.forEach((name, mapper) -> assertThatCode(() -> mapper.selectList(null))
                .as("MySQL query for %s", name).doesNotThrowAnyException());
    }

    @Test
    void initializesAdministratorWithoutCreatingPublicDemoAccounts() {
        assertThat(users.findByUsername("release-admin")).isPresent();
        assertThat(users.findByUsername("test01")).isEmpty();
        assertThat(users.findByUsername("teacher01")).isEmpty();
    }
}
