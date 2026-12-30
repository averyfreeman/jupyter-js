import type { Component } from 'solid-js';

export const App: Component = () => {
  return (
    <div class="min-h-screen bg-base-300 text-base-content flex items-center justify-center">
      <div class="card bg-base-100 shadow-xl">
        <div class="card-body">
          <h1 class="card-title text-primary">jupyter-js</h1>
          <p class="text-sm opacity-75">Interactive Computational Notebook</p>
        </div>
      </div>
    </div>
  );
};
