---
title: React Render Optimization
description: 说明 React 渲染优化应优先通过状态下移、稳定对象引用与热点观测来缩小重渲染范围，而非盲目使用 memo。
type: topic
category: frontend
created: 2026-04-25
updated: 2026-04-25
tags:
  - react
  - performance
  - rendering
  - memoization
source_refs:
  - raw/sources/react.md
---
# React Render Optimization

## 摘要

React 渲染优化的关键不是“到处包 `memo`”，而是先识别状态更新会影响哪一段子树，再决定是调整状态位置、稳定引用，还是引入更细粒度的订阅方式。

## 关键点

- 核心观察是：组件内部一次 `setState` 会让该组件及其子树重新执行 render 逻辑。
- 如果某个子树本身很昂贵，而它又并不依赖那次状态变化，通常更有效的做法不是先上 `React.memo`，而是：
  - 把状态提到更合适的位置；
  - 让昂贵子树以稳定引用的方式透传；
  - 避免把不必要的变化传播进整棵子树。
- 这也是为什么“保持 Object Reference 稳定”在 React 性能里很重要：它不只是缓存优化，而是直接影响哪些子树会被重新计算。
- 另一条线索是：`react-scan` 这类工具能帮助观察真实的重渲染热点，比只凭直觉加 memo 更可靠。

## 相关页面

- [react](react.md)
- React Context 粒度与 Selector 路径（待补页）
