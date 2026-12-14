package com.wuxiaozhi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Grade only measurements from the two optical benches. Distances in mm. */
final class OpticsPreparation {
    private static final double LAMBDA = .0005893;

    private static void require(boolean condition, String reason) {
        if (!condition) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, reason);
    }

    static boolean supports(String code) {
        return "newton_rings".equals(code) || "air_wedge_thickness".equals(code);
    }

    static ObjectNode grade(String code, JsonNode input, ObjectMapper mapper) {
        boolean wedge = "air_wedge_thickness".equals(code);
        require(supports(code) && input.isObject() && input.toString().length() <= 20000
                && code.equals(input.path("experiment").asText()) && input.path("version").asInt()==4,
                "实验与提交内容不一致");
        long time = input.path("revision").asLong(), start = input.path("startedAt").asLong();
        require(start>0 && start<=time && time<=System.currentTimeMillis()+300000, "提交时间不正确");
        ObjectNode out = mapper.createObjectNode();
        out.put("version",4).put("experiment",code).put("revision",time).put("startedAt",start);
        if (input.has("durationSeconds")) {
            JsonNode elapsed=input.get("durationSeconds");
            require(elapsed.isIntegralNumber() && elapsed.canConvertToInt() && elapsed.asInt()>=0
                    && elapsed.asInt()<=(time-start)/1000+2, "实验操作用时不正确");
            out.put("durationSeconds",elapsed.asInt());
        }
        // Clients with an explicit end action may submit a partially filled worksheet.
        // Earlier v4 clients still submit only completed, validated runs.
        boolean explicit = input.has("endedAtStep");
        int step = explicit ? input.path("endedAtStep").asInt(-1) : 7;
        if (explicit) {
            require(input.get("endedAtStep").isIntegralNumber() && step>=0 && step<=7, "结束步骤不正确");
            out.put("endedAtStep",step);
        }
        Set<Integer> seen = new HashSet<>();
        JsonNode parts=input.path("seen");
        require(parts.isArray() && (explicit ? parts.size()<=8 : parts.size()==8), "请先认识仪器");
        for(JsonNode index:parts) require(index.isIntegralNumber() && index.canConvertToInt()
                && index.asInt()>=0 && index.asInt()<8 && seen.add(index.asInt()), "部件编号无效");
        out.set("seen",parts.deepCopy());
        int[] key = {1,0,2,wedge?0:1};
        int knowledge=0, answered=0;
        var correct=out.putArray("correct");
        JsonNode answers=input.path("answers");
        require(answers.isArray() && (explicit ? answers.size()<=4 : answers.size()==4), "请完成预习题");
        for(int i=0;i<4;i++) {
            JsonNode a=answers.path(i);
            if(explicit && (a.isNull() || a.isMissingNode())) { correct.addNull(); continue; }
            require(a.isIntegralNumber() && a.canConvertToInt() && a.asInt()>=0 && a.asInt()<3,"选项无效");
            boolean ok=a.asInt()==key[i];
            answered++;
            correct.add(ok);
            if(ok) knowledge+=5;
        }
        out.set("answers",answers.deepCopy());
        out.put("quizDone",step>=2).put("quizConfirmed",step>=2).put("knowledgeScore",knowledge);
        for(String k:List.of("mirror","sight","focus","align","value")){
            JsonNode x=input.path(k);
            if(explicit && k.equals("value") && x.isNull()) { out.putNull(k); continue; }
            require(x.isNumber() && Double.isFinite(x.asDouble()), "缺少成像或计算参数");
            out.put(k,x.asDouble());
        }
        boolean aligned=step>=4 && seen.size()==8 && input.path("setup").isBoolean() && input.path("setup").asBoolean()
                && Math.abs(out.get("mirror").asDouble()-45)<=1 && Math.abs(out.get("sight").asDouble())<=1
                && Math.abs(out.get("focus").asDouble()-12)<=.5
                && Math.abs(out.get("align").asDouble())<=(wedge?.5:.02);
        require(explicit || aligned, "请完成光路装调与校正");
        boolean restored=step==7;
        for(String k:List.of("clean","power","mounted","folded")){
            require(input.path(k).isBoolean(),"仪器状态不正确");
            restored &= input.get(k).asBoolean()==("clean".equals(k)||"folded".equals(k));
        }
        require(explicit || restored,"请复原仪器");
        String note=input.path("note").asText("").strip();
        require(input.path("note").isTextual() && (explicit || note.length()>=4) && note.length()<=800,"请补充误差分析");
        out.put("note",note);
        JsonNode readings=input.path("readings"), counts=input.path("counts");
        require(readings.isArray() && readings.size()==(wedge?20:16) && counts.isArray()
                && counts.size()==(wedge?5:0),"测量组数不正确");
        double[] x=new double[readings.size()];
        boolean measured=step>=5 && aligned;
        for(int i=0;i<x.length;i++){
            JsonNode reading=readings.get(i);
            if(explicit && reading.isNull()){ measured=false; continue; }
            x[i]=reading.asDouble();
            require(reading.isNumber() && Double.isFinite(x[i]) && Math.abs(x[i])<=100000, "读数超出范围");
            double target=wedge ? wedgePosition(i) : 25+(i<8?-1:1)*Math.sqrt((i<8?12-i:i-3)*1000*LAMBDA);
            measured &= Math.abs(x[i]-target)<=.015 && Math.abs(x[i]*100-Math.rint(x[i]*100))<1e-6
                    && (i==0 || (wedge && i%2==0) || x[i]>x[i-1]);
        }
        for(int i=0;i<counts.size();i++){
            JsonNode count=counts.get(i);
            if(explicit && count.isNull()){ measured=false; continue; }
            require(count.isIntegralNumber() && count.canConvertToInt(),"条纹间隔数不正确");
            measured &= count.asInt()==10+i;
        }
        require(explicit || measured,"请核对叉丝位置、单向测量顺序和分度、条纹间隔数");
        out.set("readings",readings.deepCopy());
        out.set("counts",counts.deepCopy());
        out.put("aligned",aligned).put("measured",measured).put("restored",restored);
        double sum=0;
        if(measured && wedge){
            for(int i=0;i<5;i++){
                int j=i*4;
                sum+=(x[j+3]-x[j+2])/(x[j+1]-x[j])*counts.get(i).asInt()*LAMBDA*500;
            }
        } else if(measured) {
            for(int i=0;i<3;i++){
                double dm=x[15-i]-x[i],dn=x[10-i]-x[i+5];
                sum+=(dm*dm-dn*dn)/(4*5*LAMBDA);
            }
        }
        double mean=sum/(wedge?5:3), value=out.get("value").asDouble();
        if(measured) out.put("mean",mean);
        boolean validValue=value>0 && value<=100000;
        require(explicit || validValue,"结果超出范围");
        boolean calculated=measured && validValue && Math.abs(value-mean)<=Math.max(.01,mean*.005);
        boolean reviewed=restored && note.length()>=4;
        var rubric=out.putArray("rubric");
        String[] labels={"预习自测","仪器认识与装调","单向测量","计算与单位","误差记录与复原"};
        int[] maxima={20,20,30,20,10};
        int[] scores={knowledge,aligned?20:0,measured?30:0,calculated?20:0,reviewed?10:0};
        int total=0;
        for(int i=0;i<labels.length;i++){
            total+=scores[i];
            rubric.addObject().put("label",labels[i]).put("max",maxima[i]).put("score",scores[i]);
        }
        return out.put("totalScore",total).put("challengeScore",total-knowledge)
                .put("passed",calculated && reviewed && total>=80 && answered==4).put("reportReady",true);
    }

    private static double wedgePosition(int i){
        return switch(i%4){
            case 0 -> 5+(8+3*(i/4))*.24;
            case 1 -> 5+(18+4*(i/4))*.24;
            case 2 -> 5;
            default -> 23;
        };
    }
}
