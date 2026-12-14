"use client";

/**
 * Keeps one widget that fails to load from taking Home down with it: the
 * others still show, and this one says it couldn't load.
 */
import { Component, type ReactNode } from "react";

export class WidgetBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
