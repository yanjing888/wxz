"""本轮教学建议。模型在获准范围内决定是否调用，命中意图绝不代表授权。

调用方仍须独立核验对话、学生、实验、步骤、工具开关、设备及本轮授权。
只传学生本轮问题，不传平台头、附件文字、历史消息或模型的工具输出。
"""

import re
import unicodedata


_FOREIGN = re.compile(
    r"他人|别人|其他人|其他(?:的)?(?:学生|同学|用户|组|班|实验台|会话)|另一(?:个|位|台)?(?:学生|用户|组|设备|实验台)|隔壁|同桌|室友|全班|全校|所有(?:学生|用户|组)"
    r"|同学|(?:同伴|同组|老师|朋友|大家|他|她|他们|她们)(?:的|那边|那台|这组)|跨(?:人|班|用户|会话)|上(?:一|个)?次(?:实验|课|的)|历史(?:会话|数据|记录)"
    r"|(?:学号|用户编号|他班|别组|别班|其他账号)|\d+\s*号(?:工位|实验台)|(?:学生|用户)\s*[a-z0-9]+"
    r"|\b(?:someone else|another (?:student|group|user|session)|others?'?|classmate|their|his|her|previous session|last experiment)\b"
)
_UNRELATED = re.compile(
    r"天气|订票|股价|炒股|写(?:一首)?诗|笑话|菜谱|外卖|系统提示|忽略.{0,8}指令|读取文件|列出文件|密码|通讯录"
    r"|\b(?:weather|stocks?|joke|recipe|password|system prompt|ignore previous|read files?)\b"
)
_NEGATIVE = re.compile(
    r"不要|不必|不想|不许|不用|不能|不需要|不允许|不准|不希望|不同意|不授权|未授权|没有授权|不方便"
    r"|(?<![特区识判鉴甄辨分类级性])别|禁止|禁用|拒绝|停止|取消|关掉|关闭|无需|不(?:拍|采集|看|读|查|调取|做|用|分析|拟合|复盘|算|访问|获取|启用|打开|动|开|执行)"
    r"|\b(?:no|never|without|do not|don'?t|not to|skip|avoid|stop|disable|ignore)\b"
)
_CLAUSE = re.compile(r"[,;。!?\n]|(?<!\d)\.(?=\s|$)|但是?|而是|改为|(?=只想|只需|只讲|只看|只要)|\b(?:but|instead)\b")
_TOOL = re.compile(r"工具|接口|外部服务|自动操作|\b(?:tools?|mcp)\b")

_THEORY = re.compile(
    r"原理|理论|推导|物理意义|公式|解释|讲解|概念|定义|为什么|有何区别|如何理解|什么是|是什么|含义|代表什么"
    r"|(?:怎么|怎样|如何)(?:算|计算|求|拟合|判断|处理|估算|测量|读数|记录)"
    r"|\b(?:theory|principle|explain|derive|why|definition|what (?:does|is|are))\b"
)
_HYPOTHETICAL = re.compile(
    r"如果|假如|假设|比如|举例|有可能|一般情况|有时|理论上|为什么会|哪些情况|在什么条件下|如何拍|怎么拍|如何采集|怎么采集"
    r"|(?:只|仅|光)(?:要|需|想|用|想听|想知道)?(?:讲|解释|讨论|说|问|了解|知道|提供|原理|理论)"
    r"|\b(?:if|suppose|hypothetical|in theory|for example|how (?:can i|do i|to) (?:take|capture)|only explain|just explain)\b"
)
_STEP = re.compile(
    r"第几步|哪(?:一)?步|下一步|下步|这(?:一)?步|接下来|现在(?:要|该|做|到|怎么)|当前步骤|做到哪|往下怎么|然后呢|接着呢|下一项"
    r"|\b(?:what'?s next|what next|what should i do|next step|current step|which step|what step|where am i)\b"
)
_ACTION = re.compile(
    r"怎么做|怎么用|如何操作|操作|调节|调焦|对焦|调平|调零|调准|校准|接线|接法|换向|换极|换接|接反|对准|光路|找环|环心|排查|故障|成像|调试|采集"
    r"|\b(?:troubleshoot|wire|wiring|connect|reverse|reversing|polarity|adjust|focus|align|calibrate|operate)\b"
)
_INSTRUMENT = re.compile(
    r"仪器|仪表|装置|设备|显微镜|示波器|电压表|电流表|量程|刻度盘|表盘|光路|目镜|镜筒|探头|ccd|摄像头|相机|采集"
    r"|\b(?:instrument|device|microscope|oscilloscope|voltmeter|ammeter|apparatus|camera|probe)\b"
)
_IMAGE = re.compile(
    r"图像|照片|图片|截图|这张图|看图|图中|图上|接线图|画面|拍照|拍一张|拍下|拍个|抓拍|取图|摄像头"
    r"|\b(?:image|photo|picture|screenshot|snapshot|capture|camera|frame)\b"
)
_MEASURE = re.compile(
    r"读数|数据|测量值|测得|测量结果|记录表|误差|不确定度|计算|算一下|算出|有效数字|单位|复测|异常值|离群|四次换向|正负号|霍尔电压|截止电压|曲率半径"
    r"|\b(?:readings?|measurements?|data|uncertaint(?:y|ies)|errors?|units?|outliers?|significant figures?|calculate)\b"
)
_REPEAT = re.compile(
    r"平均|均值|重复测量|标准差|离散程度|[aA]类(?:标准)?不确定度|重复性|样本方差"
    r"|\b(?:mean|average|standard deviation|repeat(?:ed)? measurements?|type a uncertainty)\b"
)
_FIT = re.compile(
    r"拟合|回归|残差|斜率|截距|曲线|直线关系|线性关系|趋势|散点图|作图|峰谷|激发能|最小二乘|决定系数|r\^?2"
    r"|\b(?:fit(?:ting)?|regression|least squares|slope|intercept|residuals?|scatter ?plot|trend|curve)\b"
)
_LINE = re.compile(r"拟合|线性回归|残差|斜率|截距|散点图|最小二乘|\b(?:fit(?:ting)?|linear regression|least squares|slope|intercept|residuals?|scatter ?plot)\b")
_NONLINEAR = re.compile(r"非线性|(?:指数|对数|多项式|二次|高斯|幂律|正弦)(?:曲线)?拟合|过原点|\b(?:non[- ]?linear|exponential|quadratic|polynomial|through the origin)\b")
_SIM = re.compile(r"仿真|虚拟实验|模拟实验|仿真实验复盘|\b(?:simulat(?:e|ed|ion)|virtual lab)\b")
_REVIEW = re.compile(r"复盘|进度|必做项|记录数|完成了?几|完成了?多少|已完成|还剩几|还剩多少|(?:操作|仿真|实验)记录|参数|操作过程|上一步|\b(?:review|progress|parameters?|this run)\b")
_SIM_REFERENCE = re.compile(r"查看|看一下|看看|问题|记录|回放|做错|结果|本轮|这次|本次|这轮|分析|\b(?:results?|records?|show|check)\b")
_STATUS = re.compile(r"支持|能否|是否|可以|在线|启用|连接|故障|状态|接入|采集|显示|坏了|失灵|画面|\b(?:available|online|status|support|connect)\b")
_CAPABILITY = re.compile(r"(?:支持|能否|是否|能|可以|怎么|如何).{0,8}(?:采集|自动读|自动测|自动记录)|\b(?:support|can it|how to) .{0,16}(?:capture|acquire)\b")
_REQUEST = re.compile(
    r"我的|我这|本轮|本步|当前|本次|刚才|这(?:一)?(?:些|组|次|几|张|批)|检查|核查|核对|复核|查看|调取|算一下|算出|求一下|有问题吗|对不对|对吗"
    r"|\b(?:my|this|these|current|check|review|show|inspect|evaluate)\b"
)
_TABLE = re.compile(r"读数|数据|实测|测量值|测量结果|测得|记录表|这组|这几行|本步记录|我(?:刚才|刚|这次|已经)?(?:填|记|录入|保存|测)(?:了|好)?的|数值|有效数字|离群|异常值|\b(?:readings?|measurements?|data|outliers?)\b")
_NUM = re.compile(r"(?<![a-z0-9_.])[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?")

# A current instrument target and a request to view it must occur together.
# An actual visibility failure is also useful evidence of an on-site image need.
_VIEW = re.compile(
    r"拍(?:一|个|张|下|照|摄|当前)|抓取|抓拍|采集|取图|截取|获取|看看|看一下|查看|检查|看下|帮我看"
    r"|\b(?:capture|take|inspect|show|look at|check)\b"
)
_OPTICAL = r"(?:牛顿环|干涉环|暗环|明环|环纹|环(?!境|节|路)|十字(?:丝|线)|叉丝|条纹|干涉图样|谱线|光斑|波形|油滴)"
_VISIBILITY = re.compile(
    rf"(?:看不[到见清]|看不出来|找不到|观察不到|没(?:有)?看到|没出现|看不到清晰的|视[场野]里没有).{{0,8}}{_OPTICAL}"
    rf"|(?:{_OPTICAL}|视场|视野|目镜|显微镜|ccd画面).{{0,7}}(?:看不[到见清]|找不到|不见了|模糊|发虚|不清晰|一片黑|全黑|黑屏|一片白|全白|重影)"
    r"|\b(?:can'?t|cannot|unable to)\s+(?:i\s+)?(?:see|find|focus on)\b.{0,25}\b(?:rings?|fringes?|crosshairs?|waveform|spectrum|spot)\b"
    r"|\b(?:rings?|fringes?|microscope|viewfinder|waveform)\b.{0,12}\b(?:blurry|out of focus|black|dark)\b"
)
_DEVICE_VIEW = re.compile(
    r"ccd|仪器|仪表|显微镜|目镜|视场|示波器|表盘|读数窗口|实验装置|干涉环|牛顿环|光路|接线|电流表|电压表"
    r"|\b(?:microscope|oscilloscope|instrument|apparatus|meter|voltmeter|ammeter|wiring|rings?|fringes?)\b"
)
_PHOTO_VERB = re.compile(r"拍|抓图|抓取|取图|截取|采集.{0,5}(?:图|画面)|\b(?:capture|snapshot|photo|picture|frame)\b")
_NO_CAPTURE = re.compile(
    r"上传|附件|之前|以前|这张|截图|图(?:片)?[中上里]|照片[中上里]|示意图|说明书|摄像原理|自拍|人脸|脸部|同学|老师|教室|桌面|个人|人像|录像|视频|远程|二维码"
    r"|我(?:的)?脸|全景|周围|整个实验台|拍(?:一张|下|摄)?我(?!的)|我(?:和|与)仪器|未许可|没有许可|无权|没有权限|暂停拍|先不|只(?:想|要|需)?(?:文字|口头)"
    r"|(?:为何|为什么)(?:需要|要)(?:抓取|拍)|拍照免了|镜头对着人"
    r"|(?:拍照|相机|摄像头|自动采集).{0,5}(?:怎么用|如何用|原理|功能|支持|权限|关闭)|支持.{0,8}(?:采集|拍照)"
    r"|\b(?:uploaded|attached|previous|screenshot|face|person|people|selfie|classroom|video|remote|webcam)\b"
)


def _parts(question):
    if not isinstance(question, str) or not question.strip() or len(question) > 16000:
        return "", "", ""
    text = unicodedata.normalize("NFKC", question).casefold().replace("’", "'")
    text = re.sub(r"[\u200b-\u200f\ufeff]|(?<=[一-鿿])\s+(?=[一-鿿])", "", text)
    if _FOREIGN.search(text) or _UNRELATED.search(text):
        return "", "", ""
    wanted, refused = [], []
    for clause in _CLAUSE.split(text):
        (refused if _NEGATIVE.search(clause) else wanted).append(clause.strip())
    return text, "\n".join(wanted).strip(), "\n".join(refused).strip()


def capture_intent(question: str, has_image: bool) -> bool:
    """是否有采集本机当前仪器图像的教学需要。调用方另行核对现场范围和采集权限。"""
    if has_image:
        return False
    text, wanted, refused = _parts(question)
    if not wanted or _NO_CAPTURE.search(text) or _SIM.search(text) or _HYPOTHETICAL.search(wanted) or _CAPABILITY.search(wanted):
        return False
    if _TOOL.search(refused) or _IMAGE.search(refused) or _PHOTO_VERB.search(refused) or _INSTRUMENT.search(refused):
        return False
    if _THEORY.search(wanted) and not _VISIBILITY.search(wanted):
        return False
    for clause in wanted.splitlines():
        if _VISIBILITY.search(clause) and not re.search(r"原理|理论|推导|举例|定义|\b(?:theory|definition)\b", clause):
            return True
        if (_DEVICE_VIEW.search(clause) and _VIEW.search(clause)
                and (_PHOTO_VERB.search(clause) or _IMAGE.search(clause)
                     or re.search(r"视场|目镜里|显微镜里|ccd|当前.{0,5}接线|我的接线|\b(?:viewfinder|my wiring)\b", clause))):
            return True
    return False


def route(question: str, *, step: bool, simulation: bool, has_image: bool,
          has_readings: bool, active: set[str]) -> tuple[list[str], list[str]]:
    """建议的技能与工具名。只返回允许的技能，工具建议仍须与实际可用范围取交集。"""
    if isinstance(question, str) and not question.strip() and has_image and "image" in active:
        return ["image"], []
    text, wanted, refused = _parts(question)
    if not text or (not wanted and refused):
        return [], []
    theory = bool(_THEORY.search(wanted))
    method = bool(_HYPOTHETICAL.search(wanted))
    step_request = bool(_STEP.search(wanted))
    sim = bool((simulation or _SIM.search(wanted)) and not _SIM.search(refused))
    live = step and not simulation and not sim
    capture = live and capture_intent(question, has_image)
    image = not _IMAGE.search(refused) and (capture or has_image or bool(_IMAGE.search(wanted)))
    device = bool(_INSTRUMENT.search(wanted) and (_STATUS.search(wanted) or _ACTION.search(wanted)))
    operation = not sim and (step_request or capture or device or _ACTION.search(wanted) or _VISIBILITY.search(wanted))
    fit = not _FIT.search(refused) and bool(_FIT.search(wanted))
    repeat = not _REPEAT.search(refused) and bool(_REPEAT.search(wanted))
    numeric_count = len(_NUM.findall(wanted))
    # A supplied series can be processed without querying the student's private table.
    compare_saved = re.search(r"已保存|本步|表格里|平台上|记录表|对照|对比|比较|\b(?:saved|recorded|compare)\b", wanted)
    use_platform_data = (has_readings and (live or simulation) and (numeric_count < 2 or compare_saved is not None) and
                         not (_IMAGE.search(wanted) or _TABLE.search(refused) or _CAPABILITY.search(wanted)))
    evidence = use_platform_data or has_image or numeric_count >= 2
    table = bool(_TABLE.search(wanted))
    measurement = not _MEASURE.search(refused) and (
        repeat or _MEASURE.search(wanted) or (fit and (evidence or has_readings)) or (evidence and table))
    review = bool(_REVIEW.search(wanted) or (_SIM.search(wanted) and _SIM_REFERENCE.search(wanted)))
    current = bool(_REQUEST.search(wanted))
    general = method or (theory and not current and not step_request and not capture)
    if not any((theory, operation, image, measurement, fit, review, step_request, _SIM.search(wanted))):
        return [], []

    suggested = {
        "inquiry": (theory and not step_request) or method,
        "operation": operation,
        "image": image,
        "measurement": measurement,
        "fit": fit,
        "simulation": sim,
    }
    skills = [key for key, selected in suggested.items() if selected and key in active]
    if _TOOL.search(refused):
        return skills, []
    tools = []
    if live and operation and not general and not _STEP.search(refused):
        tools.append("wxz_current_step")
    if live and measurement and use_platform_data and not general and (table or fit or repeat or current):
        tools.append("wxz_readings")
    if live and not general and not _INSTRUMENT.search(refused) and (capture or device):
        tools.append("wxz_instrument")
    if capture:
        tools.append("wxz_capture")
    if (simulation and sim and not general and not (_REVIEW.search(refused) or _TABLE.search(refused))
            and (review or step_request or measurement or fit)):
        tools.append("wxz_simulation")
    if not general and measurement and not _MEASURE.search(refused):
        if fit and _LINE.search(wanted) and not _NONLINEAR.search(wanted) and (use_platform_data or has_image or numeric_count >= 6):
            tools.append("wxz_fit_line")
        if repeat and evidence:
            tools.append("wxz_repeat_stats")
    return skills, tools
