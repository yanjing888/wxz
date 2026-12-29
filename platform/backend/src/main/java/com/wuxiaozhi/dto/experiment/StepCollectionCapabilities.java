package com.wuxiaozhi.dto.experiment;

/** Public step metadata. Never include device addresses, tokens or student data. */
public record StepCollectionCapabilities(boolean manualEntry, boolean scaleReading, boolean ccdCapture,
                                         boolean simulatedDevice, boolean simulationOnly) {
    public String guidance() {
        if (simulationOnly) return "独立仿真，仿真记录只能用于仿真分析，不可作为实物测量值。";
        if (simulatedDevice) return "本步仅有模拟仪器，模拟值不能当作实测读数或写入正式数据。";
        String entry = manualEntry ? "本步可手工填写并保存读数。" : "本步没有读数填写栏。";
        String scale = scaleReading ? "可用“检查读数”核对手填刻度。" : "";
        String camera = ccdCapture
                ? "本步已配置仪器拍照，连接状态未知，需学生主动拍摄并确认发送，或明确授权按需拍照，工位状态以本次查询为准。"
                : "本步未开放仪器拍照。";
        return entry + scale + camera + "无法自动读取仪器数值。";
    }
}
