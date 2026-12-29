// Undefined follows the expert's default connectors. An explicit [] disables all of them.
export function expertAccess(scope, capabilities, mode, connectors) {
  const supported = capabilities?.modes?.includes('craft') === true &&
    Array.isArray(capabilities.mcpServers) && capabilities.mcpServers.some(item => item?.id === 'wxz-data')
  const selected = connectors === undefined || (Array.isArray(connectors) && connectors.includes('wxz-data'))
  const available = supported && selected && mode === 'craft' && scope.active !== false && !scope.readOnly
  const lab = !!scope.labSessionId && !!scope.stepId && !scope.attemptId && !scope.simulation
  const simulation = !!scope.attemptId && !scope.labSessionId
  const readings = lab && scope.collection?.manualEntry === true
  const revision = scope.collection?.stationRevision
  const capture = lab && scope.collection?.autoCapture === true && typeof revision === 'string' && !!revision.trim()
  return {
    supported, selected,
    relevant: readings || simulation || capture,
    autoReadings: available && readings,
    autoSimulationProgress: available && simulation,
    autoCapture: available && capture,
    autoCaptureRevision: available && capture ? revision : undefined
  }
}

// Only positive, currently usable grants are part of a chat request.
export function applyExpertAccess(options, access, grants) {
  for (const key of ['autoReadings', 'autoSimulationProgress', 'autoCapture']) {
    if (access[key] && grants[key] === true) options[key] = true
    else delete options[key]
  }
  if (options.autoCapture) options.autoCaptureRevision = access.autoCaptureRevision
  else delete options.autoCaptureRevision
}

export function accessSummary(grants) {
  return [
    grants.autoReadings && '正式读数',
    grants.autoSimulationProgress && '仿真进度',
    grants.autoCapture && '仪器拍照'
  ].filter(Boolean).join('、')
}
