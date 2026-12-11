import bpy,os,json,shutil,hashlib,contextlib,io
base=r'D:\yanjing\97 projects\物小智-landa\physics-lab'
sc=bpy.context.scene;kind='gamma' if 'γ射线' in bpy.data.filepath else 'relativity';dest=os.path.join(base,'assets','models');backup='previous position backup';manifest=json.loads(sc['web_rig_manifest'])
code=open(os.path.join(base,'authoring','computer-power-desktop.py'),encoding='utf-8').read();exec(code[code.index('old=json.load'):].replace("'computerDesktopRevision':'R1'","'computerDesktopRevision':sc.get('computer_desktop_revision')"))
