package com.wuxiaozhi.config;

import com.baomidou.mybatisplus.annotation.FieldStrategy;
import com.baomidou.mybatisplus.autoconfigure.MybatisPlusProperties;
import com.baomidou.mybatisplus.autoconfigure.MybatisPlusPropertiesCustomizer;
import com.baomidou.mybatisplus.core.incrementer.DefaultIdentifierGenerator;
import com.baomidou.mybatisplus.core.incrementer.IdentifierGenerator;
import com.baomidou.mybatisplus.extension.plugins.MybatisPlusInterceptor;
import com.baomidou.mybatisplus.extension.plugins.inner.OptimisticLockerInnerInterceptor;
import org.apache.ibatis.session.LocalCacheScope;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.DependsOn;

@Configuration(proxyBeanMethods = false)
public class PersistenceConfig {
    @Bean
    IdentifierGenerator identifiers() {
        // The mentor API accepts canonical UUIDs, including the hyphens.
        return new IdentifierGenerator() {
            @Override
            public Number nextId(Object entity) {
                return DefaultIdentifierGenerator.getInstance().nextId(entity);
            }

            @Override
            public String nextUUID(Object entity) {
                return java.util.UUID.randomUUID().toString();
            }
        };
    }

    @Bean
    MybatisPlusPropertiesCustomizer persistenceDefaults() {
        return properties -> {
            var config = properties.getConfiguration();
            if (config == null) {
                config = new MybatisPlusProperties.CoreConfiguration();
                properties.setConfiguration(config);
            }
            config.setMapUnderscoreToCamelCase(true);
            // A legacy null wait_for_teacher is different from the default for a new task.
            config.setCallSettersOnNulls(true);
            config.setLocalCacheScope(LocalCacheScope.STATEMENT);
            properties.getGlobalConfig().getDbConfig().setUpdateStrategy(FieldStrategy.ALWAYS);
        };
    }

    @Bean
    @DependsOn("teachingSchema")
    MybatisPlusInterceptor mybatisPlusInterceptor() {
        var interceptor = new MybatisPlusInterceptor();
        interceptor.addInnerInterceptor(new OptimisticLockerInnerInterceptor());
        return interceptor;
    }
}
