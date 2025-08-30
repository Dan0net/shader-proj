import React, { useEffect } from 'react';

export interface ShaderControl {
  id: string;
  name: string;
  min: number;
  max: number;
  value: number | [number, number] | [number, number, number] | [number, number, number, number]; // Support for float, int, vec2, vec3, vec4
  step: number;
  type: 'float' | 'int' | 'vec2' | 'vec3' | 'vec4'; // Type of uniform
}

interface ShaderControlsProps {
  controls: ShaderControl[];
  onControlsChange: (controls: ShaderControl[]) => void;
  onValueChange: (name: string, value: number | [number, number] | [number, number, number] | [number, number, number, number]) => void;
  fragmentShader: string;
}

export default function ShaderControls({ controls, onControlsChange, onValueChange, fragmentShader }: ShaderControlsProps) {
  // Auto-detect uniforms from shader code
  const detectUniforms = React.useCallback(() => {
    const floatUniformRegex = /uniform\s+float\s+(\w+)\s*;/g;
    const intUniformRegex = /uniform\s+int\s+(\w+)\s*;/g;
    const vec2UniformRegex = /uniform\s+vec2\s+(\w+)\s*;/g;
    const vec3UniformRegex = /uniform\s+vec3\s+(\w+)\s*;/g;
    const vec4UniformRegex = /uniform\s+vec4\s+(\w+)\s*;/g;
    type Detected = { name: string; type: 'float' | 'int' | 'vec2' | 'vec3' | 'vec4'; config?: { defaultVal: number; min: number; max: number } };
    const matches: Detected[] = [];

    // Helper: extract optional config comment near a uniform declaration
    const extractConfigNear = (source: string, startIdx: number) => {
      // Try trailing comment on the same line
      const nlIdx = source.indexOf('\n', startIdx);
      const lineEnd = nlIdx === -1 ? source.length : nlIdx;
      const sameLine = source.slice(startIdx, lineEnd);
      let comment: string | null = null;
      const slashesIdx = sameLine.indexOf('//');
      if (slashesIdx !== -1) {
        comment = sameLine.slice(slashesIdx + 2).trim();
      } else {
        // Try the next line if it starts with //
        const nextNl = nlIdx;
        if (nextNl !== -1) {
          const nextNextNl = source.indexOf('\n', nextNl + 1);
          const nextLine = source.slice(nextNl + 1, nextNextNl === -1 ? source.length : nextNextNl).trim();
          if (nextLine.startsWith('//')) {
            comment = nextLine.replace(/^\/\//, '').trim();
          }
        }
      }
      if (!comment) return undefined;
      // Parse pattern: Default: X, Range: A to B
      const m = comment.match(/Default\s*:\s*([-+]?\d*\.?\d+)\s*,\s*Range\s*:\s*([-+]?\d*\.?\d+)\s*(?:to|-)\s*([-+]?\d*\.?\d+)/i);
      if (!m) return undefined;
      const def = parseFloat(m[1]);
      const min = parseFloat(m[2]);
      const max = parseFloat(m[3]);
      if ([def, min, max].some(n => Number.isNaN(n))) return undefined;
      return { defaultVal: def, min, max };
    };
    let match;
    
    // Find float uniforms
  while ((match = floatUniformRegex.exec(fragmentShader)) !== null) {
      const uniformName = match[1];
      // Skip built-in uniforms
      if (!['iTime', 'iMouse', 'iResolution'].includes(uniformName)) {
    matches.push({ name: uniformName, type: 'float', config: extractConfigNear(fragmentShader, match.index) });
      }
    }
    
    // Find int uniforms
  while ((match = intUniformRegex.exec(fragmentShader)) !== null) {
      const uniformName = match[1];
      // Skip built-in uniforms
      if (!['iTime', 'iMouse', 'iResolution'].includes(uniformName)) {
    matches.push({ name: uniformName, type: 'int', config: extractConfigNear(fragmentShader, match.index) });
      }
    }
    
    // Find vec2 uniforms
  while ((match = vec2UniformRegex.exec(fragmentShader)) !== null) {
      const uniformName = match[1];
      // Skip built-in uniforms
      if (!['iTime', 'iMouse', 'iResolution'].includes(uniformName)) {
    matches.push({ name: uniformName, type: 'vec2', config: extractConfigNear(fragmentShader, match.index) });
      }
    }
    
    // Find vec3 uniforms
  while ((match = vec3UniformRegex.exec(fragmentShader)) !== null) {
      const uniformName = match[1];
      // Skip built-in uniforms
      if (!['iTime', 'iMouse', 'iResolution'].includes(uniformName)) {
    matches.push({ name: uniformName, type: 'vec3', config: extractConfigNear(fragmentShader, match.index) });
      }
    }
    
    // Find vec4 uniforms
  while ((match = vec4UniformRegex.exec(fragmentShader)) !== null) {
      const uniformName = match[1];
      // Skip built-in uniforms
      if (!['iTime', 'iMouse', 'iResolution'].includes(uniformName)) {
    matches.push({ name: uniformName, type: 'vec4', config: extractConfigNear(fragmentShader, match.index) });
      }
    }
    
    return matches;
  }, [fragmentShader]);

  // Auto-detect uniforms when shader code changes
  useEffect(() => {
  const detectedUniforms = detectUniforms();
    const detectedUniformNames = new Set(detectedUniforms.map(u => u.name));
    const existingControls = controls.filter(c => detectedUniformNames.has(c.name));
    const existingNames = new Set(existingControls.map(c => c.name));
    
  const newControls = (detectedUniforms as Array<{ name: string; type: 'float' | 'int' | 'vec2' | 'vec3' | 'vec4'; config?: { defaultVal: number; min: number; max: number } }>)
      .filter(uniform => !existingNames.has(uniform.name))
.map((uniform) => {
        let defaultValue: number | [number, number] | [number, number, number] | [number, number, number, number] = 0.5;
    const cfg = uniform.config;
        
        // Create default values based on vector type
        switch(uniform.type) {
          case 'vec2':
            defaultValue = [0.5, 0.5] as [number, number];
            break;
          case 'vec3':
            defaultValue = [0.5, 0.5, 0.5] as [number, number, number];
            break;
          case 'vec4':
            defaultValue = [0.5, 0.5, 0.5, 0.5] as [number, number, number, number];
            break;
          case 'int':
            // For integers, use 0 as default value
            defaultValue = 0;
            break;
        }
        
        const min = cfg?.min ?? 0;
        const max = cfg?.max ?? 1;
        const baseStep = calculateStep(min, max);
        // If a scalar default is provided, apply to scalar or replicate across components
        if (typeof cfg?.defaultVal === 'number') {
          const d = cfg.defaultVal;
          if (uniform.type === 'vec2') defaultValue = [d, d];
          else if (uniform.type === 'vec3') defaultValue = [d, d, d];
          else if (uniform.type === 'vec4') defaultValue = [d, d, d, d];
          else defaultValue = d;
        }
        return {
          id: `auto-${Date.now()}-${uniform.name}`,
          name: uniform.name,
          min,
          max,
          value: defaultValue,
          step: uniform.type === 'int' ? 1 : baseStep,
          type: uniform.type
        } as ShaderControl;
      });
    
    // Update controls: keep only existing ones that are still detected + add new ones
    if (existingControls.length !== controls.length || newControls.length > 0) {
      onControlsChange([...existingControls, ...newControls]);
    }
  }, [fragmentShader, detectUniforms, controls, onControlsChange]);

  // Choose a step that yields a reasonable number of slider steps across the current range
  // Uses a "nice number" approach (1, 2, 5, 10) scaled by order of magnitude.
  const calculateStep = (min: number, max: number) => {
    const range = Math.abs(max - min);
    if (!isFinite(range) || range === 0) return 0.01;

    // Aim for around this many slider steps across the range
    const desiredTicks = 50; // adjust to taste (100-300 typical)
    const rawStep = range / desiredTicks;

    const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep))); // 10^floor(log10(raw))
    const residual = rawStep / magnitude; // between [1, 10)
    let niceBase: number;
    if (residual <= 1) niceBase = 1;
    else if (residual <= 2) niceBase = 2;
    else if (residual <= 5) niceBase = 5;
    else niceBase = 10;

    let step = niceBase * magnitude;

    // Cap extreme precision and round to a sensible number of significant digits
    // Avoid step being effectively 0 due to floating point
    step = parseFloat(step.toPrecision(6));

    // Safety floor for extremely tiny ranges
    const minStep = 1e-6;
    if (step < minStep) step = minStep;
    return step;
  };

  // Ensure steps are computed when shader/controls load or change
  useEffect(() => {
    if (!controls || controls.length === 0) return;
    let changed = false;
    const updated = controls.map((c) => {
      const expected = c.type === 'int' ? 1 : calculateStep(c.min, c.max);
      if (Math.abs((c.step ?? 0) - expected) > 1e-12) {
        changed = true;
        return { ...c, step: expected };
      }
      return c;
    });
    if (changed) {
      onControlsChange(updated);
    }
  }, [fragmentShader, controls, onControlsChange]);

  // Automatic removal of controls is handled in the useEffect

  const handleValueChange = (id: string, value: number, component?: number) => {
    const updatedControls = controls.map(control => {
      if (control.id === id) {
        if ((control.type === 'vec2' || control.type === 'vec3' || control.type === 'vec4') && component !== undefined) {
          // Update only one component of the vector
          let newVec: number[];
          
          switch(control.type) {
            case 'vec2':
              newVec = [...(control.value as [number, number])];
              break;
            case 'vec3':
              newVec = [...(control.value as [number, number, number])];
              break;
            case 'vec4':
              newVec = [...(control.value as [number, number, number, number])];
              break;
          }
          
          newVec[component] = value;
          
          if (control.type === 'vec2') {
            return { ...control, value: newVec as [number, number] };
          } else if (control.type === 'vec3') {
            return { ...control, value: newVec as [number, number, number] };
          } else {
            return { ...control, value: newVec as [number, number, number, number] };
          }
        } else {
          return { ...control, value };
        }
      }
      return control;
    });
    
    onControlsChange(updatedControls);
    
    const control = updatedControls.find(c => c.id === id);
    if (control) {
      // For vector types we need to send the whole array
      onValueChange(control.name, control.value);
    }
  };

  const handleControlUpdate = (id: string, field: 'min' | 'max' | 'value', newValue: number, component?: number) => {
    const updatedControls = controls.map(control => {
      if (control.id === id) {
        const updatedValue = { ...control };
        
        if (field === 'value' && (control.type === 'vec2' || control.type === 'vec3' || control.type === 'vec4') && component !== undefined) {
          // Update one component of a vector type
          let newVec: number[];
          
          switch(control.type) {
            case 'vec2':
              newVec = [...(control.value as [number, number])];
              newVec[component] = newValue;
              updatedValue.value = newVec as [number, number];
              break;
            case 'vec3':
              newVec = [...(control.value as [number, number, number])];
              newVec[component] = newValue;
              updatedValue.value = newVec as [number, number, number];
              break;
            case 'vec4':
              newVec = [...(control.value as [number, number, number, number])];
              newVec[component] = newValue;
              updatedValue.value = newVec as [number, number, number, number];
              break;
          }
        } else {
          updatedValue[field] = newValue;
        }
        
        // Recalculate step when min/max changes
        if (field === 'min' || field === 'max') {
          updatedValue.step = calculateStep(updatedValue.min, updatedValue.max);
        }
        
        // Clamp value to new range
        if (field === 'min' || field === 'max') {
          if (control.type === 'vec2') {
            // Clamp both components of vec2
            const newVec = [...(control.value as [number, number])];
            newVec[0] = Math.max(updatedValue.min, Math.min(updatedValue.max, newVec[0]));
            newVec[1] = Math.max(updatedValue.min, Math.min(updatedValue.max, newVec[1]));
            updatedValue.value = newVec as [number, number];
          } else if (control.type === 'vec3') {
            // Clamp all three components of vec3
            const newVec = [...(control.value as [number, number, number])];
            newVec[0] = Math.max(updatedValue.min, Math.min(updatedValue.max, newVec[0]));
            newVec[1] = Math.max(updatedValue.min, Math.min(updatedValue.max, newVec[1]));
            newVec[2] = Math.max(updatedValue.min, Math.min(updatedValue.max, newVec[2]));
            updatedValue.value = newVec as [number, number, number];
          } else if (control.type === 'vec4') {
            // Clamp all four components of vec4
            const newVec = [...(control.value as [number, number, number, number])];
            newVec[0] = Math.max(updatedValue.min, Math.min(updatedValue.max, newVec[0]));
            newVec[1] = Math.max(updatedValue.min, Math.min(updatedValue.max, newVec[1]));
            newVec[2] = Math.max(updatedValue.min, Math.min(updatedValue.max, newVec[2]));
            newVec[3] = Math.max(updatedValue.min, Math.min(updatedValue.max, newVec[3]));
            updatedValue.value = newVec as [number, number, number, number];
          } else {
            updatedValue.value = Math.max(updatedValue.min, Math.min(updatedValue.max, updatedValue.value as number));
          }
        }
        
        return updatedValue;
      }
      return control;
    });
    
    onControlsChange(updatedControls);
    
    const control = updatedControls.find(c => c.id === id);
    if (control && field === 'value') {
      onValueChange(control.name, control.value);
    }
  };

  return (
    <div className="bg-gray-800">
      {/* Controls List */}
      {controls.length > 0 && (
        <div className="px-4 py-2 space-y-3 max-h-48 overflow-y-auto">
          {controls.map((control) => (
            <div key={control.id} className="space-y-1">
              {/* Float or Int uniform control */}
              {(control.type === 'float' || control.type === 'int') && (
                <div className="flex items-center space-x-2">
                  <label className="text-gray-300 text-xs font-mono flex-shrink-0 w-16" title={control.name}>
                    {control.name}
                  </label>
                  <input
                    type="range"
                    min={control.min}
                    max={control.max}
                    step={control.type === 'int' ? 1 : control.step}
                    value={control.value as number}
                    onChange={(e) => {
                      const val = control.type === 'int' 
                        ? parseInt(e.target.value) 
                        : parseFloat(e.target.value);
                      handleValueChange(control.id, val);
                    }}
                    className="flex-1 h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                  />
                  <div className="flex items-center space-x-1 flex-shrink-0">
                    <input
                      type="number"
                      value={control.value as number}
                      onChange={(e) => {
                        const val = control.type === 'int' 
                          ? parseInt(e.target.value) || 0
                          : parseFloat(e.target.value) || 0;
                        handleControlUpdate(control.id, 'value', val);
                      }}
                      className="w-12 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                      step={control.type === 'int' ? 1 : control.step}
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
              )}
              
              {/* Vec2 uniform control */}
              {control.type === 'vec2' && (
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <label className="text-gray-300 text-xs font-mono flex-shrink-0 w-16" title={control.name}>
                      {control.name}
                    </label>
                    
                    {/* Both components stacked horizontally in one row */}
                    <div className="flex-1 flex items-center space-x-2">
                      <div className="flex-1 flex items-center space-x-1">
                        {/* First component */}
                        <input
                          type="range"
                          min={control.min}
                          max={control.max}
                          step={control.step}
                          value={(control.value as [number, number])[0]}
                          onChange={(e) => handleValueChange(control.id, parseFloat(e.target.value), 0)}
                          className="flex-1 h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                        />
                        <input
                          type="number"
                          value={(control.value as [number, number])[0]}
                          onChange={(e) => handleControlUpdate(control.id, 'value', parseFloat(e.target.value) || 0, 0)}
                          className="w-12 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                          step={control.step}
                          min={control.min}
                          max={control.max}
                        />
                      </div>
                      
                      <div className="flex-1 flex items-center space-x-1">
                        {/* Second component */}
                        <input
                          type="range"
                          min={control.min}
                          max={control.max}
                          step={control.step}
                          value={(control.value as [number, number])[1]}
                          onChange={(e) => handleValueChange(control.id, parseFloat(e.target.value), 1)}
                          className="flex-1 h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                        />
                        <input
                          type="number"
                          value={(control.value as [number, number])[1]}
                          onChange={(e) => handleControlUpdate(control.id, 'value', parseFloat(e.target.value) || 0, 1)}
                          className="w-12 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                          step={control.step}
                          min={control.min}
                          max={control.max}
                        />
                      </div>
                    </div>
                    
                    <div className="flex items-center space-x-1 flex-shrink-0">
                      {/* Range controls (min/max) - shared for both components */}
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
              )}
              
              {/* Vec3 uniform control */}
              {control.type === 'vec3' && (
                <div className="space-y-1">
                  <div className="flex items-center flex-wrap gap-2">
                    <label className="text-gray-300 text-xs font-mono flex-shrink-0 w-16" title={control.name}>
                      {control.name}
                    </label>
                    
                    {/* All three components stacked horizontally in one row */}
                    <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1">
                        {/* First component */}
                        <input
                          type="range"
                          min={control.min}
                          max={control.max}
                          step={control.step}
                          value={(control.value as [number, number, number])[0]}
                          onChange={(e) => handleValueChange(control.id, parseFloat(e.target.value), 0)}
                          className="flex-1 min-w-0 w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                        />
                        <input
                          type="number"
                          value={(control.value as [number, number, number])[0]}
                          onChange={(e) => handleControlUpdate(control.id, 'value', parseFloat(e.target.value) || 0, 0)}
                          className="w-10 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                          step={control.step}
                          min={control.min}
                          max={control.max}
                        />
                        {/* Second component */}
                        <input
                          type="range"
                          min={control.min}
                          max={control.max}
                          step={control.step}
                          value={(control.value as [number, number, number])[1]}
                          onChange={(e) => handleValueChange(control.id, parseFloat(e.target.value), 1)}
                          className="flex-1 min-w-0 w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                        />
                        <input
                          type="number"
                          value={(control.value as [number, number, number])[1]}
                          onChange={(e) => handleControlUpdate(control.id, 'value', parseFloat(e.target.value) || 0, 1)}
                          className="w-10 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                          step={control.step}
                          min={control.min}
                          max={control.max}
                        />
                        {/* Third component */}
                        <input
                          type="range"
                          min={control.min}
                          max={control.max}
                          step={control.step}
                          value={(control.value as [number, number, number])[2]}
                          onChange={(e) => handleValueChange(control.id, parseFloat(e.target.value), 2)}
                          className="flex-1 min-w-0 w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                        />
                        <input
                          type="number"
                          value={(control.value as [number, number, number])[2]}
                          onChange={(e) => handleControlUpdate(control.id, 'value', parseFloat(e.target.value) || 0, 2)}
                          className="w-10 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                          step={control.step}
                          min={control.min}
                          max={control.max}
                        />
                    </div>
                    
                    <div className="flex items-center gap-1 flex-none w-full sm:w-auto order-last sm:order-none">
                      {/* Range controls (min/max) - shared for all components */}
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
              )}
              
              {/* Vec4 uniform control */}
              {control.type === 'vec4' && (
                <div className="space-y-1">
                  <div className="flex items-center flex-wrap gap-2">
                    <label className="text-gray-300 text-xs font-mono flex-shrink-0 w-16" title={control.name}>
                      {control.name}
                    </label>
                    
                    {/* All four components stacked horizontally in one row */}
                    <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1">
                        {/* First component */}
                        <input
                          type="range"
                          min={control.min}
                          max={control.max}
                          step={control.step}
                          value={(control.value as [number, number, number, number])[0]}
                          onChange={(e) => handleValueChange(control.id, parseFloat(e.target.value), 0)}
                          className="flex-1 min-w-0 w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                        />
                        <input
                          type="number"
                          value={(control.value as [number, number, number, number])[0]}
                          onChange={(e) => handleControlUpdate(control.id, 'value', parseFloat(e.target.value) || 0, 0)}
                          className="w-9 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                          step={control.step}
                          min={control.min}
                          max={control.max}
                        />
                        {/* Second component */}
                        <input
                          type="range"
                          min={control.min}
                          max={control.max}
                          step={control.step}
                          value={(control.value as [number, number, number, number])[1]}
                          onChange={(e) => handleValueChange(control.id, parseFloat(e.target.value), 1)}
                          className="flex-1 min-w-0 w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                        />
                        <input
                          type="number"
                          value={(control.value as [number, number, number, number])[1]}
                          onChange={(e) => handleControlUpdate(control.id, 'value', parseFloat(e.target.value) || 0, 1)}
                          className="w-9 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                          step={control.step}
                          min={control.min}
                          max={control.max}
                        />
                        {/* Third component */}
                        <input
                          type="range"
                          min={control.min}
                          max={control.max}
                          step={control.step}
                          value={(control.value as [number, number, number, number])[2]}
                          onChange={(e) => handleValueChange(control.id, parseFloat(e.target.value), 2)}
                          className="flex-1 min-w-0 w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                        />
                        <input
                          type="number"
                          value={(control.value as [number, number, number, number])[2]}
                          onChange={(e) => handleControlUpdate(control.id, 'value', parseFloat(e.target.value) || 0, 2)}
                          className="w-9 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                          step={control.step}
                          min={control.min}
                          max={control.max}
                        />
                        {/* Fourth component */}
                        <input
                          type="range"
                          min={control.min}
                          max={control.max}
                          step={control.step}
                          value={(control.value as [number, number, number, number])[3]}
                          onChange={(e) => handleValueChange(control.id, parseFloat(e.target.value), 3)}
                          className="flex-1 min-w-0 w-full h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer slider"
                        />
                        <input
                          type="number"
                          value={(control.value as [number, number, number, number])[3]}
                          onChange={(e) => handleControlUpdate(control.id, 'value', parseFloat(e.target.value) || 0, 3)}
                          className="w-9 px-1 py-0.5 bg-gray-700 border border-gray-600 rounded text-white text-xs text-center focus:outline-none focus:ring-1 focus:ring-purple-500"
                          step={control.step}
                          min={control.min}
                          max={control.max}
                        />
                    </div>
                    
                    <div className="flex items-center gap-1 flex-none w-full sm:w-auto order-last sm:order-none">
                      {/* Range controls (min/max) - shared for all components */}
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
              )}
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

      <style>{`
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