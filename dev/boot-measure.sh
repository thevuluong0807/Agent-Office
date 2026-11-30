#!/bin/sh
# Đo khởi động lạnh (thời gian thật, CDP cổng riêng): first frame, full quality, long task > 50 ms trong 3 s đầu.
# dùng: sh dev/boot-measure.sh dev/out/<trang>.html [cổng=9472] [chờ ms=12000]
PRE='window.__lt=[];new PerformanceObserver((l)=>{for(const e of l.getEntries())__lt.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:"longtask",buffered:true})' \
EXPR='JSON.stringify({b:(({init,first,full,started,done})=>({init,first,full,started,done}))(O3D.bootTimes()||{}),wait:O3D.bootTimes()?.wait?.size,fcp:Math.round(performance.getEntriesByType("paint").find(e=>e.name==="first-contentful-paint")?.startTime??-1),lt:__lt.filter(t=>t[0]<3000)})' \
WS=1280,760 node --experimental-websocket "$(dirname "$0")/cdp.mjs" "file://$(realpath "$1")" "${3:-12000}" "${2:-9472}"
