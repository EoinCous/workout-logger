const MultiSelectFilter = ({ label, options, selectedValues, allValue, onChange }) => {
  const toggleOption = (value) => {
    if (value === allValue) {
      onChange([allValue]);
      return;
    }

    const currentValues = selectedValues.filter((selectedValue) => selectedValue !== allValue);
    const nextValues = currentValues.includes(value)
      ? currentValues.filter((selectedValue) => selectedValue !== value)
      : [...currentValues, value];

    onChange(nextValues.length > 0 ? nextValues : [allValue]);
  };

  return (
    <details className="multi-select-filter">
      <summary aria-label={label}>
        <span>{label}</span>
        <span className="multi-select-chevron" aria-hidden="true">▾</span>
      </summary>
      <div className="multi-select-options" role="group" aria-label={`${label} options`}>
        {options.map((option) => (
          <label className="multi-select-option" key={option.value}>
            <input
              type="checkbox"
              checked={selectedValues.includes(option.value)}
              onChange={() => toggleOption(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </details>
  );
};

export default MultiSelectFilter;
