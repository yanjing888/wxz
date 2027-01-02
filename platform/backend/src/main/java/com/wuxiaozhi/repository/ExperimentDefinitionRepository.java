package com.wuxiaozhi.repository;

import com.wuxiaozhi.entity.ExperimentDefinition;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface ExperimentDefinitionRepository extends BaseRepository<ExperimentDefinition, String> {}
