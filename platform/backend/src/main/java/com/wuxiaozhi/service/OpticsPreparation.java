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
        Set<Integer> seen = new HashSet<>();
        JsonNode parts=input.path("seen");
        require(parts.isArray() && parts.size()==8, "请先认识仪器");
        for(JsonNode index:parts) require(index.isIntegralNumber() && index.canConvertToInt()
                && index.asInt()>=0 && index.asInt()<8 && seen.add(index.asInt()), "部件编号无效");
        out.set("seen",parts.deepCopy());
        int[] key = {1,0,2,wedge?0:1};
        int knowledge=0;
        var correct=out.putArray("correct");
        JsonNode answers=input.path("answers");
        require(answers.isArray() && answers.size()==4, "请完成预习题");
        for(int i=0;i<4;i++) {
            JsonNode a=answers.get(i);
            require(a.isIntegralNumber() && a.canConvertToInt() && a.asInt()>=0 && a.asInt()<3,"选项无效");
            boolean ok=a.asInt()==key[i];
            correct.add(ok);
            if(ok) knowledge+=5;
        }
        out.set("answers",answers.deepCopy());
        out.put("quizDone",true).put("quizConfirmed",true).put("knowledgeScore",knowledge);
        for(String k:List.of("mirror","sight","focus","align","value")){
            JsonNode x=input.path(k);
            require(x.isNumber() && Double.isFinite(x.asDouble()), "缺少成像或计算参数");
            out.put(k,x.asDouble());
        }
        require(input.path("setup").isBoolean() && input.path("setup").asBoolean()
                && Math.abs(out.get("mirror").asDouble()-45)<=1 && Math.abs(out.get("sight").asDouble())<=1
                && Math.abs(out.get("focus").asDouble()-12)<=.5
                && Math.abs(out.get("align").asDouble())<=(wedge?.5:.02),"请完成光路装调与校正");
        for(String k:List.of("clean","power","mounted")){
            require(input.path(k).isBoolean() && input.get(k).asBoolean()=="clean".equals(k),"请复原仪器");
        }
        require(input.path("folded").isBoolean() && input.get("folded").asBoolean(),"请收起底镜");
        String note=input.path("note").asText("").strip();
        require(input.path("note").isTextual() && note.length()>=4 && note.length()<=800,"请补充误差分析");
        out.put("note",note);
        JsonNode readings=input.path("readings"), counts=input.path("counts");
        require(readings.isArray() && readings.size()==(wedge?20:16) && counts.isArray()
                && counts.size()==(wedge?5:0),"测量组数不正确");
        double[] x=new double[readings.size()];
        for(int i=0;i<x.length;i++){
            x[i]=readings.get(i).asDouble();
            double target=wedge ? wedgePosition(i) : 25+(i<8?-1:1)*Math.sqrt((i<8?12-i:i-3)*1000*LAMBDA);
            require(readings.get(i).isNumber() && Math.abs(x[i]-target)<=.015
                    && Math.abs(x[i]*100-Math.rint(x[i]*100))<1e-6
                    && (i==0 || (wedge && i%2==0) || x[i]>x[i-1]),"请核对叉丝位置、单向测量顺序和分度");
        }
        out.set("readings",readings.deepCopy());
        out.set("counts",counts.deepCopy());
        double sum=0;
        if(wedge){
            for(int i=0;i<5;i++){
                int j=i*4;
                require(counts.get(i).isIntegralNumber() && counts.get(i).canConvertToInt()
                        && counts.get(i).asInt()==10+i,"条纹间隔数不正确");
                sum+=(x[j+3]-x[j+2])/(x[j+1]-x[j])*counts.get(i).asInt()*LAMBDA*500;
            }
        } else {
            for(int i=0;i<3;i++){
                double dm=x[15-i]-x[i],dn=x[10-i]-x[i+5];
                sum+=(dm*dm-dn*dn)/(4*5*LAMBDA);
            }
        }
        double mean=sum/(wedge?5:3), value=out.get("value").asDouble();
        require(value>0 && value<=100000,"结果超出范围");
        boolean calculated=Math.abs(value-mean)<=Math.max(.01,mean*.005);
        int total=60+knowledge+(calculated?20:0);
        var rubric=out.putArray("rubric");
        String[] labels={"预习自测","仪器认识与装调","单向测量","计算与单位","误差记录与复原"};
        int[] maxima={20,20,30,20,10};
        for(int i=0;i<labels.length;i++){
            rubric.addObject().put("label",labels[i]).put("max",maxima[i])
                    .put("score",i==0?knowledge:i==3&&!calculated?0:maxima[i]);
        }
        return out.put("mean",mean).put("totalScore",total).put("challengeScore",total-knowledge)
                .put("passed",calculated && total>=80).put("reportReady",true);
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
