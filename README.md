# 课脉 · 培养方案工作台

实验心理学第三课要学生用统计功效规划样本量，哪门课已经教过它？课脉把这样的教研问题定位到具体课次。教师可以对照教材和课程目标，补上先修知识，更新教学大纲。学生可查看缺课影响，按依赖关系补学。

**[直接打开课脉](https://dingyuzero.github.io/kemai-curriculum/)**　·　[八学期、32 门课的学院矩阵](https://dingyuzero.github.io/kemai-curriculum/?example=extended)　·　[男声实操演示](https://github.com/dingyuzero/kemai-curriculum/releases/latest/download/kemai-demo.mp4)

## 选择运行方式

| 使用方式 | 怎样打开 | 数据与功能 |
| --- | --- | --- |
| 公开网页 | 用现代浏览器打开上方链接，免登录 | 教材导入、图谱与诊断、方案试排、大纲导出、个人技能树。修改保存在当前浏览器，可以导出备份。 |
| Windows 10/11 x64 离线版 | [下载免安装 ZIP](https://github.com/dingyuzero/kemai-curriculum/releases/latest/download/kemai-windows-x64.zip)，完整解压，双击 `启动课脉.cmd` | 内含 Python 和全部网页资源。可断网使用，也可在局域网共享课堂。 |
| Windows 离线 AI 版 | [下载 AI 准备包](https://github.com/dingyuzero/kemai-curriculum/releases/latest/download/kemai-ai-windows-x64.zip)，完整解压，在有网的电脑双击 `准备模型.cmd`，随后复制整个文件夹 | 一次下载约 4.7 GB 模型。目标电脑双击 `启动课脉.cmd`，即可离线生成和审阅课次草案。使用 CPU 推理，速度取决于电脑。 |
| macOS / Linux | [下载本地版](https://github.com/dingyuzero/kemai-curriculum/releases/latest/download/kemai-portable.zip)，解压，在已有 Python 3.9 或更高版本的电脑运行 `python3 server.py` | 仅依赖 Python 标准库。可断网使用，另装 Ollama 和对应模型可启用本机 AI。 |

运行本机版后请保留启动窗口。教师入口自动在浏览器打开。如要让学生用各自的设备加入，在同一局域网运行 `启动课脉.cmd --lan` 或 `python3 server.py --lan`，将窗口中的**学生入口**分发给学生。启动窗口同时显示教师和学生两种入口。

## 试用示例

1. 在「衔接诊断」中选择「统计功效」，对照实验心理学第三课的要求。将练习补进行为科学统计学第四课，查看修订对缺口的影响。
2. 在「培养方案」中打开行为科学统计学的教学大纲，导出包含新练习、课次重点和材料依据的 Word 文档。
3. 在「课堂技能树」中从学生视图记录缺课。查看直接和间接受影响的课次，补学后再点亮相应知识。

主案例的八门课名来自北京语言大学心理与认知科学学院公开资料，课次、排课和授课安排为演示设计。扩展示例增加 24 门虚拟课程，展示八学期中 128 个课次的衔接。课程编辑页列有原始出处。

## 源码运行

`dist/` 包含完整静态网页和浏览器端依赖，`server.py` 提供本机课堂、SQLite 持久化与 Ollama 接口。在仓库根目录运行 `python3 server.py`。有 Ollama 的电脑可使用默认模型 `qwen2.5:7b-instruct`；环境变量 `KEMAI_MODEL` 可选择其他支持结构化输出的模型。前端使用的 PDF.js 和 JSZip 许可保存在 `dist/lib/`。Windows 包附带 Python 运行时许可，AI 准备包另附 Ollama 与 Qwen 许可。
