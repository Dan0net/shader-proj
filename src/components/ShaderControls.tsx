import React, { useState, useEffect } from 'react';
import { Plus, X, Sliders, RefreshCw } from 'lucide-react';

export interface ShaderControl {
  id: string;
  name: string;
  min: number;
  max: number;
  value: number;
  step: number;
}

interface ShaderControlsProps {
  controls: ShaderControl[];
  onControlsChange: (controls: ShaderControl[]) => void;
  onValueChange: (name: string, value: number) => void;
  fragmentShader: string;
}

export default function ShaderControls({ controls, onControlsChange, onValueChange, fragmentShader }: ShaderControlsProps) {
  // Auto-detect uniforms from shader code
  const detectUniforms = React.useCallback(() => {
    const uniformRegex = /uniform\s+float\s+(\w+)\s*;/g;
    const matches = [];
    let match;
    
    while ((match = uniformRegex.exec(fragmentShader)) !== null) {
      const uniformName = match[1];
      // Skip built-in uniforms
      if (!['iTime', 'iMouse', 'iResolution'].includes(uniformName)) {
        matches.push(uniformName);
      }
    }
    
    return matches;
  }, [fragmentShader]);

  // Auto-detect uniforms when shader code changes
  useEffect(() => {
    const detectedUniforms = detectUniforms();
    const existingNames = new Set(controls.map(c => c.name));
    
    const newControls = detectedUniforms
      .filter(name => !existingNames.has(name))
      .map(name => ({
        id: `auto-${Date.now()}-${name}`,
        name,
        min: 0,
        max: 1,
        value: 0.5,
        step: 0.01
      }));
    
    if (newControls.length > 0) {
      onControlsChange([...controls, ...newControls]);
    }
  }, [fragmentShader, detectUniforms, controls, onControlsChange]);

  const calculateStep = (min: number, max: number) => {
    const range = max - min;
    if (range <= 1) return 0.01;
    if (range <= 10) return 0.1;
    if (range <= 100) return 1;
    return 10;
  };

  const handleRemoveControl = (id: string) => {
    onControlsChange(controls.filter(c => c.id !== id));
  };

  const handleValueChange = (id: string, value: number) => {
    const updatedControls = controls.map(control => 
      control.id === id ? { ...control, value } : control
    );
    onControlsChange(updatedControls);
    
    const control = controls.find(c => c.id === id);
    if (control) {
      onValueChange(control.name, value);
    }
  };

  const handleControlUpdate = (id: string, field: 'min' | 'max' | 'value', newValue: number) => {
    const updatedControls = controls.map(control => {
      if (control.id === id) {
        const updated = { ...control, [field]: newValue };
        // Recalculate step when min/max changes
        if (field === 'min' || field === 'max') {
          updated.step = calculateStep(updated.min, updated.max);
        }
        // Clamp value to new range
        if (field === 'min' || field === 'max') {
          updated.value = Math.max(updated.min, Math.min(updated.max, updated.value));
        }
        return updated;
      }
      return control;
    });
    onControlsChange(updatedControls);
    
    const control = updatedControls.find(c => c.id === id);
    if (control && field === 'value') {
      onValueChange(control.name, newValue);
    }
  };

  return (
    <div className="bg-gray-800">
      {/* Controls List */}
      {controls.length > 0 && (
        <div className="px-4 py-2 space-y-3 max-h-48 overflow-y-auto">
          {controls.map((control) => (
            <div key={control.id} className="space-y-1">
              <div className="flex items-center space-x-2">
                <label className="text-gray-300 text-xs font-mono flex-shrink-0 w-16" title={control.name}>
                  {control.name}
                </label>
                <input
                  type="range"
                  min={control.min}
                  max={control.max}
                  step={control.step}
                  value={control.value}
                  onChange={(e) => handleValueChange(control.id, parseFloat(e.target.value))}
                  className="flex-1 h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                />
                <div className="flex items-center space-x-1 flex-shrink-0">
                  <input
                    type="number"
                    value={control.value}
                    onChange={(e) => handleControlUpdate(control.id, 'value', parseFloat(e.target.value) || 0)}
                    className="w-12 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                    step={control.step}
                    min={control.min}
                    max={control.max}
                  />
                  <input
                    type="number"
                    value={control.min}
                    onChange={(e) => handleControlUpdate(control.id, 'min', parseFloat(e.target.value) || 0)}
                    className="w-10 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                    step={control.step}
                  />
                  <input
                    type="number"
                    value={control.max}
                    onChange={(e) => handleControlUpdate(control.id, 'max', parseFloat(e.target.value) || 0)}
                    className="w-10 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                    step={control.step}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Auto-detected uniforms info */}
      {controls.length === 0 && (
        <div className="px-4 py-3 text-center">
          <p className="text-gray-400 text-xs mb-2">
            No uniform variables detected
          </p>
          <p className="text-gray-500 text-xs">
            Add "uniform float myVariable;" to your shader code
          </p>
        </div>
      )}

      <style jsx>{`
        .slider::-webkit-slider-thumb {
          appearance: none;
          height: 12px;
          width: 12px;
          border-radius: 50%;
          background: #8b5cf6;
          cursor: pointer;
          border: none;
        }
        .slider::-moz-range-thumb {
          height: 12px;
          width: 12px;
          border-radius: 50%;
          background: #8b5cf6;
          cursor: pointer;
          border: none;
        }
      `}</style>
    </div>
  );
}