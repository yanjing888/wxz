package com.wuxiaozhi.repository;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.baomidou.mybatisplus.core.metadata.TableInfoHelper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import org.springframework.dao.OptimisticLockingFailureException;

import java.io.Serializable;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/** Shared operations for complete entities. Use explicit column updates for partial writes. */
public interface BaseRepository<T, ID extends Serializable> extends BaseMapper<T> {
    default Optional<T> findById(ID id) {
        return Optional.ofNullable(selectById(id));
    }

    default List<T> findAll() {
        return selectList(null);
    }

    default List<T> findAllById(Collection<ID> ids) {
        return ids.isEmpty() ? List.of() : selectBatchIds(ids);
    }

    default boolean existsById(ID id) {
        return selectById(id) != null;
    }

    default long count() {
        return selectCount(null);
    }

    default void deleteAll() {
        delete(Wrappers.emptyWrapper());
    }

    default T save(T row) {
        var table = TableInfoHelper.getTableInfo(row.getClass());
        var key = (Serializable) table.getPropertyValue(row, table.getKeyProperty());
        boolean create = key == null;
        if (table.isWithVersion()) {
            // New versioned records (including those with an assigned code) start at zero.
            String field = table.getVersionFieldInfo().getProperty();
            create = table.getPropertyValue(row, field) == null;
            if (create) table.setPropertyValue(row, field, 0L);
        } else if (table.getIdType() == IdType.INPUT) {
            create = !exists(Wrappers.<T>query().eq(table.getKeyColumn(), key));
        }
        if (create) {
            insert(row);
        } else if (updateById(row) != 1) {
            // Never reinsert a deleted record, or ignore a stale optimistic write.
            throw new OptimisticLockingFailureException("记录已变更，请刷新后重试");
        }
        return row;
    }
}
