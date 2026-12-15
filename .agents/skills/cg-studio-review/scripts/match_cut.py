"""Suggest new playheads for prior visual notes. All observations remain open for human or agent review."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import numpy as np
from check import digest, load, require

SIZE = 72
LIMIT = 16000
MAX_BYTES = 256 * 1024**2


def analyse(path, tools):
    require(path.is_file() and 0 < path.stat().st_size <= MAX_BYTES, "select a local movie up to 256 MiB")
    require(path.suffix.lower() in {".mp4", ".mov", ".m4v"}, "select MOV, M4V or MP4")
    before = digest(path)
    exe = lambda name: str((tools/(name+(".exe" if sys.platform=="win32" else ""))).resolve(strict=True))
    src = ["-protocol_whitelist","file","-f","mov","-i",str(path.resolve())]
    probe = json.loads(subprocess.check_output([exe("ffprobe"),"-v","error","-show_streams",
        "-show_entries","stream=codec_type,width,height,start_time,duration,nb_frames,channels,sample_rate,channel_layout:stream_disposition=attached_pic:stream_side_data=rotation",
        "-of","json",*src],timeout=90))
    video = [s for s in probe["streams"] if s["codec_type"]=="video" and not s.get("disposition",{}).get("attached_pic")]
    audio = [s for s in probe["streams"] if s["codec_type"]=="audio"]
    require(len(video)==1 and len(audio)<=1, "need one video and at most one audio track")
    v = video[0]
    require(abs(float(v["start_time"])) < 0.001, "nonzero video origin needs manual alignment")
    require(0 < int(v["nb_frames"]) <= LIMIT, "limit is 16000 displayed frames")
    duration = float(v["duration"])
    require(0 < duration <= 900, "use a shorter local export")
    args = [exe("ffmpeg"),"-nostdin","-v","error","-xerror","-threads","2","-filter_threads","1",*src]
    sequence = subprocess.check_output([*args,"-map","0:V:0","-an","-vf",f"scale={SIZE}:{SIZE}:flags=area,format=gray",
        "-fps_mode","passthrough","-frames:v",str(LIMIT+1),"-f","rawvideo","pipe:1"],timeout=300)
    frames = np.frombuffer(sequence,dtype=np.uint8).reshape(-1,SIZE,SIZE)
    require(len(frames) == int(v["nb_frames"]), "frame count changed during decode")
    times = json.loads(subprocess.check_output([exe("ffprobe"),"-v","error","-threads","2","-select_streams","V:0",
        "-show_frames","-show_entries","frame=best_effort_timestamp_time","-of","json",*src],timeout=300))
    when = np.array([float(row["best_effort_timestamp_time"]) for row in times["frames"]])
    require(len(when)==len(frames) and abs(when[0])<.001 and np.all(np.diff(when)>0) and when[-1]<=duration,
            "unexpected display timestamps")
    sound = None
    if audio:
        a=audio[0]
        pcm=subprocess.check_output([*args,"-map","0:a:0","-vn","-c:a","pcm_f32le","-f","hash","-hash","sha256","pipe:1"],timeout=180)
        sound=dict(sample_rate=a.get("sample_rate"),channels=a.get("channels"),layout=a.get("channel_layout"),
                   offset=a.get("start_time"),digest=pcm.decode("ascii").strip())
    require(before==digest(path),"export changed during scan")
    w,h = v["width"], v["height"]
    if any(abs(side.get("rotation",0)) % 180 == 90 for side in v.get("side_data_list",[])):
        w,h=h,w
    meta=dict(name=path.name,width=w,height=h,bytes=path.stat().st_size,sha256=before,duration=duration)
    return frames,when,sound,meta


def match(a,ta,b,tb,t):
    """Compare a centred moment with two neighbours. Ambiguous scenes get no suggestion."""
    i = int(np.argmin(abs(ta-t)))
    centre = a[i].astype(np.int16)
    if centre.std()<8:
        return {"why":"low contrast"}
    # Skip thin edge regions where matte or player borders can differ.
    def gap(target,index):
        delta=np.empty(len(b))
        for start in range(0,len(b),512):
            block=b[index[start:start+512],4:-4,4:-4].astype(np.int16)
            delta[start:start+len(block)]=np.abs(block-target[4:-4,4:-4]).mean(axis=(1,2))
        return delta
    primary = gap(centre,np.arange(len(b)))
    score=primary.copy()*2
    weight=2
    for offset in (-0.12,0.12):
        if not ta[0]<=ta[i]+offset<=ta[-1]:
            continue
        neighbour = np.argmin(abs(ta-(ta[i]+offset)))
        targets = tb+(ta[neighbour]-ta[i])
        right = np.searchsorted(tb,targets).clip(0,len(tb)-1)
        left = (right-1).clip(0)
        selected = np.where(abs(tb[left]-targets)<abs(tb[right]-targets),left,right)
        score += gap(a[neighbour].astype(np.int16),selected)
        weight += 1
    score/=weight
    j=int(np.argmin(score))
    if primary[j]>13 or score[j]>18:
        return {"why":"no close picture"}
    distant=score[np.abs(tb-tb[j])>.5]
    if len(distant) and distant.min() < score[j]*1.25+2:
        return {"why":"similar frames at multiple times"}
    return dict(seconds=round(float(tb[j]),6),source_frame=i,candidate_frame=j,
                mean_difference=round(float(primary[j]),3),why="picture match for inspection")


def run(args):
    d=load(args.review)
    require(d["client"]==args.client and d["job"]==args.job,"different client or job")
    require(args.revision.strip() and args.revision.strip()!=d["revision"],"give the new revision")
    require(not args.out.exists() and args.out.suffix.lower()==".json","choose a new JSON file")
    require(0 < args.before.stat().st_size <= MAX_BYTES and d["asset"]["sha256"]==digest(args.before),"prior file differs from the review or is too large")
    require(len(d["notes"])<=80,"review at most 80 notes at a time")
    a,ta,sa,old=analyse(args.before,args.bin)
    require(old["sha256"]==d["asset"]["sha256"] and old["bytes"]==d["asset"]["bytes"],"prior file mismatch")
    b,tb,sb,new=analyse(args.after,args.bin)
    require(new["sha256"]!=old["sha256"],"unchanged export")
    require(abs((old["width"]/old["height"])/(new["width"]/new["height"])-1)<.02,"different crop ratio needs manual review")
    sound="no audio tracks" if sa is None and sb is None else ("identical decoded audio, rate, channels and start" if sa==sb else "audio or timing differs")
    summary={"comparison":old["sha256"],"candidate":new["sha256"],"sound":sound,
             "frames":[len(a),len(b)],"times":[],"status":"manual review required"}
    for number,n in enumerate(d["notes"],1):
        prior=n.get("checked")
        seconds=n["seconds"] if "seconds" in n and n["origin"]==old["sha256"] else None
        if isinstance(prior,dict) and prior.get("sha256")==old["sha256"] and prior.get("revision")==d["revision"]:
            seconds=prior.get("seconds",seconds)
        n["checked"]=None
        n.pop("suggestion",None)
        if type(seconds) not in (float,int) or not 0<=seconds<old["duration"]:
            found={"why":"no valid current time"}
        else:
            found=match(a,ta,b,tb,seconds)
            if "seconds" in found:
                n["suggestion"]={"seconds":found["seconds"],"sha256":new["sha256"],"revision":args.revision,
                                 "source":old["sha256"],"sourceSeconds":seconds}
        summary["times"].append(dict(note=number,**found))
    d.update(asset=new,comparison=old,revision=args.revision)
    with args.out.open("x",encoding="utf-8") as out:
        json.dump(d,out,indent=2)
    return summary


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for k in ("review","before","after"):
        p.add_argument(k,type=Path)
    for k in ("client","job","revision","bin","out"):
        p.add_argument("--"+k,required=True,type=Path if k in ("bin","out") else str)
    try:
        print(json.dumps(run(p.parse_args()),indent=2))
    except (ValueError, KeyError, OSError, TypeError, IndexError, subprocess.SubprocessError) as e:
        p.exit(2,f"Check failed. {e}\n")
