package com.wuxiaozhi.dto.experiment;

/** Public step metadata. Never include device addresses, tokens or student data. */
public record StepCollectionCapabilities(boolean manualEntry, boolean scaleReading, boolean ccdCapture,
                                         boolean simulatedDevice, boolean simulationOnly) {
    public String guidance() {
        if (simulationOnly) return "独立仿真，仿真记录只能用于仿真分析，不可作为实物测量值。";
        if (simulatedDevice) return "本步仅有模拟仪器，模拟值不能当作实测读数或写入正式数据。";
        String entry = "学生在“步骤检查”中提交图片、表格和说明，在“我的数据”中查看已提交材料。"
                + "提交材料不会自动分享给导师。";
        String scale = scaleReading ? "核对刻度时，请学生提供实际读数、单位或清晰的刻度照片。" : "";
        String camera = ccdCapture
                ? "本步已配置仪器拍照，连接状态未知，需学生主动拍摄并确认发送，或明确授权按需拍照，工位状态以本次查询为准。"
                : "本步未开放仪器拍照。";
        return entry + scale + camera + "无法自动读取仪器数值。";
    }
}
