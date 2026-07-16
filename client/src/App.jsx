import { useState, useEffect, useRef } from 'react';
import './App.css';

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:5000/api';

function App() {
  // File states
  const [templateFile, setTemplateFile] = useState(null);
  const [excelFile, setExcelFile] = useState(null);
  const [templateName, setTemplateName] = useState('');
  const [excelName, setExcelName] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploadStatus, setUploadStatus] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  // Participant list preview (top 10 loaded after upload)
  const [participantsPreview, setParticipantsPreview] = useState([]);
  
  // Placement/Font config states
  const [x, setX] = useState(1000);
  const [y, setY] = useState(728);
  const [fontFamily, setFontFamily] = useState('Georgia');
  const [fontSize, setFontSize] = useState(65);
  const [fontColor, setFontColor] = useState('#4c1d95');
  const [bold, setBold] = useState(true);
  const [italic, setItalic] = useState(true);
  const [textAlignment, setTextAlignment] = useState('center');

  // Email Configuration
  const [senderEmail, setSenderEmail] = useState('');
  const [appPassword, setAppPassword] = useState('');
  const [subject, setSubject] = useState('Certificate of Participation - ML Explore Workshop');
  const [bodyTemplate, setBodyTemplate] = useState(
    `Dear {{name}},\n\nThank you for participating in the ML Explore Workshop conducted by ACE Club, SRKR Engineering College.\n\nPlease find your participation certificate attached.\n\nRegards,\nACE Club Team`
  );
  
  // Advanced SMTP options (collapsible)
  const [showAdvancedSmtp, setShowAdvancedSmtp] = useState(false);
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState(465);
  const [smtpSecure, setSmtpSecure] = useState(true);

  // Background Task status states
  const [taskStatus, setTaskStatus] = useState('idle'); // 'idle' | 'processing' | 'completed' | 'failed'
  const [currentAction, setCurrentAction] = useState(''); // 'generate' | 'send' | 'retry'
  const [totalParticipants, setTotalParticipants] = useState(0);
  const [genCount, setGenCount] = useState(0);
  const [sentCount, setSentCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [logs, setLogs] = useState([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [hasUploadedFiles, setHasUploadedFiles] = useState(false);

  // Image dimension tracker for drag mapping
  const [naturalWidth, setNaturalWidth] = useState(0);
  const [naturalHeight, setNaturalHeight] = useState(0);
  const imageRef = useRef(null);
  const previewContainerRef = useRef(null);

  // Polling interval tracker
  const pollIntervalRef = useRef(null);

  // Fetch current status on mount
  useEffect(() => {
    fetchStatus();
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  // Poll for status updates when a background job is running
  useEffect(() => {
    if (taskStatus === 'processing') {
      if (!pollIntervalRef.current) {
        pollIntervalRef.current = setInterval(fetchStatus, 1500);
      }
    } else {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    }
  }, [taskStatus]);

  // Handle template image loading to grab resolution
  const handleImageLoaded = (e) => {
    setNaturalWidth(e.target.naturalWidth);
    setNaturalHeight(e.target.naturalHeight);
    // Set default coordinates to center if they are out of image boundary
    if (x > e.target.naturalWidth || y > e.target.naturalHeight) {
      setX(Math.round(e.target.naturalWidth / 2));
      setY(Math.round(e.target.naturalHeight / 2));
    }
  };

  // Fetch job state from API
  const fetchStatus = async () => {
    try {
      const res = await fetch(`${API_BASE}/status`);
      if (!res.ok) throw new Error('Failed to fetch status');
      const data = await res.json();
      
      setTaskStatus(data.status);
      setCurrentAction(data.currentAction);
      setTotalParticipants(data.total);
      setGenCount(data.generated);
      setSentCount(data.sent);
      setFailedCount(data.failed);
      setErrorMessage(data.error || '');
      setHasUploadedFiles(data.hasFilesUploaded);
      
      if (data.hasFilesUploaded && data.templateFilename) {
        // Load the template statically from server uploads
        setPreviewUrl(`http://localhost:5000/api/uploads/${data.templateFilename}`);
        // Strip out the timestamp for cleaner display
        const cleanName = data.templateFilename.replace(/^\d+-/, '');
        setTemplateName(cleanName);
      }
      
      if (data.logs) {
        setLogs(data.logs);
      }
    } catch (err) {
      console.error('Error polling status:', err);
    }
  };

  // Handle dragging the name overlay over the template preview
  const handleMouseDown = (e) => {
    e.preventDefault();
    const imgEl = imageRef.current;
    if (!imgEl || !naturalWidth || !naturalHeight) return;

    const handleMouseMove = (moveEvent) => {
      const rect = imgEl.getBoundingClientRect();
      let clientX = moveEvent.clientX;
      let clientY = moveEvent.clientY;

      // Compute coordinate percent relative to the scaled image dimensions
      let percentX = (clientX - rect.left) / rect.width;
      let percentY = (clientY - rect.top) / rect.height;

      // Keep inside bounds [0, 1]
      percentX = Math.max(0, Math.min(1, percentX));
      percentY = Math.max(0, Math.min(1, percentY));

      // Translate back to natural image resolution coords
      const calculatedX = Math.round(percentX * naturalWidth);
      const calculatedY = Math.round(percentY * naturalHeight);

      setX(calculatedX);
      setY(calculatedY);
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  // File selection triggers
  const onTemplateChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setTemplateFile(file);
      setTemplateName(file.name);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const onExcelChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setExcelFile(file);
      setExcelName(file.name);
    }
  };

  // Submit files to `/upload`
  const handleUpload = async (e) => {
    e.preventDefault();
    if (!templateFile || !excelFile) {
      alert('Please select both a template image and an Excel file.');
      return;
    }

    setIsUploading(true);
    setUploadStatus('Uploading files...');

    const formData = new FormData();
    formData.append('template', templateFile);
    formData.append('excel', excelFile);

    try {
      const res = await fetch(`${API_BASE}/upload`, {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      setUploadStatus('Files uploaded & verified successfully!');
      setParticipantsPreview(data.participants || []);
      setTotalParticipants(data.participantCount);
      setHasUploadedFiles(true);
      fetchStatus();
    } catch (err) {
      setUploadStatus(`Error: ${err.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  // Start Generation Job
  const handleGenerateOnly = async () => {
    try {
      setErrorMessage('');
      const res = await fetch(`${API_BASE}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          x, y, fontFamily, fontSize, fontColor, bold, italic, textAlignment
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start generation');
      fetchStatus();
    } catch (err) {
      alert(err.message);
    }
  };

  // Start Sending Job
  const handleSendEmails = async () => {
    if (!senderEmail || !appPassword) {
      alert('Please fill in both sender email and app password credentials.');
      return;
    }

    try {
      setErrorMessage('');
      const res = await fetch(`${API_BASE}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderEmail,
          appPassword,
          smtpHost,
          smtpPort,
          smtpSecure,
          subject,
          bodyTemplate,
          x, y, fontFamily, fontSize, fontColor, bold, italic, textAlignment
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start mailer');
      fetchStatus();
    } catch (err) {
      alert(err.message);
    }
  };

  // Start Retry Job
  const handleRetryFailed = async () => {
    try {
      setErrorMessage('');
      const res = await fetch(`${API_BASE}/retry`, {
        method: 'POST'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to retry deliveries');
      fetchStatus();
    } catch (err) {
      alert(err.message);
    }
  };

  // Reset UI status fields
  const getProgressPercentage = () => {
    if (totalParticipants === 0) return 0;
    const progressCount = currentAction === 'generate' ? genCount : (sentCount + failedCount);
    return Math.round((progressCount / totalParticipants) * 100);
  };

  // Helper for dynamic fonts in preview
  const getDraggableStyles = () => {
    if (!naturalWidth || !naturalHeight) return {};

    const percentLeft = (x / naturalWidth) * 100;
    const percentTop = (y / naturalHeight) * 100;

    // Estimate font size mapping relative to image scaled dimensions
    let displayFontSize = 14;
    if (imageRef.current) {
      const displayWidth = imageRef.current.clientWidth;
      displayFontSize = (fontSize / naturalWidth) * displayWidth;
    }

    return {
      left: `${percentLeft}%`,
      top: `${percentTop}%`,
      fontFamily: fontFamily,
      fontSize: `${displayFontSize}px`,
      color: fontColor,
      fontWeight: bold ? 'bold' : 'normal',
      fontStyle: italic ? 'italic' : 'normal',
      textAlign: textAlignment
    };
  };

  return (
    <div className="app-container">
      {/* Header Bar */}
      <header className="app-header">
        <div className="brand-section">
          <h1>ACE Club Certificate Automator</h1>
          <p>Automate personalized certificate generation and email distribution for campus events.</p>
        </div>
        <div className="badge">MERN Production Mode</div>
      </header>

      {/* Main Layout Grid */}
      <main className="dashboard-grid">
        
        {/* Left Side: Setup & Settings */}
        <section className="sidebar">
          
          {/* Card 1: File Uploader */}
          <div className="card">
            <h2 className="card-title">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              1. Upload Assets
            </h2>
            <form onSubmit={handleUpload} className="file-upload-container">
              <label className={`upload-zone ${templateFile ? 'active' : ''}`}>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                <span>Template Image</span>
                {templateFile ? (
                  <span className="upload-filename">{templateName}</span>
                ) : (
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>PNG/JPG only</span>
                )}
                <input type="file" accept="image/png, image/jpeg, image/jpg" style={{ display: 'none' }} onChange={onTemplateChange} />
              </label>

              <label className={`upload-zone ${excelFile ? 'active' : ''}`}>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                <span>Excel Spreadsheet</span>
                {excelFile ? (
                  <span className="upload-filename">{excelName}</span>
                ) : (
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>.xlsx/.xls only</span>
                )}
                <input type="file" accept=".xlsx, .xls" style={{ display: 'none' }} onChange={onExcelChange} />
              </label>
              
              <button 
                type="submit" 
                className="btn btn-primary" 
                style={{ gridColumn: 'span 2', marginTop: '4px' }}
                disabled={!templateFile || !excelFile || isUploading || taskStatus === 'processing'}
              >
                {isUploading ? 'Processing Excel...' : 'Upload & Parse Files'}
              </button>
            </form>

            {uploadStatus && (
              <div style={{ fontSize: '13px', color: uploadStatus.includes('Error') ? 'var(--error)' : 'var(--success)', marginTop: '4px', fontWeight: '500' }}>
                {uploadStatus}
              </div>
            )}

            {participantsPreview.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' }}>Parsed Rows (First {participantsPreview.length}):</span>
                <div className="participants-preview-list">
                  {participantsPreview.map((p, i) => (
                    <div className="participant-row-item" key={i}>
                      <span>{i + 1}. <strong>{p.name}</strong></span>
                      <span className="email">{p.email}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Card 2: Customize Font Position */}
          <div className="card">
            <h2 className="card-title">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
              2. Positioning & Font Config
            </h2>
            
            <div className="form-row">
              <div className="form-group">
                <label>X coordinate (pixels)</label>
                <input type="number" value={x} onChange={(e) => setX(parseInt(e.target.value) || 0)} />
              </div>
              <div className="form-group">
                <label>Y coordinate (pixels)</label>
                <input type="number" value={y} onChange={(e) => setY(parseInt(e.target.value) || 0)} />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Font Family</label>
                <select value={fontFamily} onChange={(e) => setFontFamily(e.target.value)}>
                  <option value="Arial">Arial</option>
                  <option value="Times New Roman">Times New Roman</option>
                  <option value="Courier New">Courier New</option>
                  <option value="Georgia">Georgia</option>
                  <option value="Comic Sans MS">Comic Sans MS</option>
                  <option value="Impact">Impact</option>
                  <option value="Trebuchet MS">Trebuchet MS</option>
                  <option value="Verdana">Verdana</option>
                </select>
              </div>
              <div className="form-group">
                <label>Text Align</label>
                <select value={textAlignment} onChange={(e) => setTextAlignment(e.target.value)}>
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>Font Size (px)</label>
                <input type="number" value={fontSize} onChange={(e) => setFontSize(parseInt(e.target.value) || 20)} />
              </div>
              <div className="form-group">
                <label>Font Color</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input type="color" value={fontColor} onChange={(e) => setFontColor(e.target.value)} style={{ padding: '0', width: '38px', height: '38px', border: 'none', background: 'none', cursor: 'pointer' }} />
                  <input type="text" value={fontColor} onChange={(e) => setFontColor(e.target.value)} style={{ flex: '1' }} />
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '20px', fontSize: '14px', color: 'var(--text-secondary)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <input type="checkbox" checked={bold} onChange={(e) => setBold(e.target.checked)} />
                Bold
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <input type="checkbox" checked={italic} onChange={(e) => setItalic(e.target.checked)} />
                Italic
              </label>
            </div>
          </div>

          {/* Card 3: SMTP Credentials & Mail templates */}
          <div className="card">
            <h2 className="card-title">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
              3. Email Details
            </h2>

            <div className="form-row">
              <div className="form-group">
                <label>Sender Gmail</label>
                <input 
                  type="email" 
                  placeholder="organizer@gmail.com" 
                  value={senderEmail} 
                  onChange={(e) => setSenderEmail(e.target.value)} 
                />
              </div>
              <div className="form-group">
                <label>App Password</label>
                <input 
                  type="password" 
                  placeholder="xxxx xxxx xxxx xxxx" 
                  value={appPassword} 
                  onChange={(e) => setAppPassword(e.target.value)} 
                />
              </div>
            </div>

            {/* Advanced SMTP settings toggler */}
            <div style={{ fontSize: '13px' }}>
              <span 
                onClick={() => setShowAdvancedSmtp(!showAdvancedSmtp)} 
                style={{ color: 'var(--primary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: '500' }}
              >
                {showAdvancedSmtp ? '▼ Hide SMTP Configuration' : '▶ Advanced SMTP Configuration (Non-Gmail)'}
              </span>
            </div>

            {showAdvancedSmtp && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '12px', backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <div className="form-group">
                  <label>SMTP Host</label>
                  <input type="text" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Port</label>
                    <input type="number" value={smtpPort} onChange={(e) => setSmtpPort(parseInt(e.target.value) || 465)} />
                  </div>
                  <div className="form-group" style={{ justifyContent: 'center' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', marginTop: '16px' }}>
                      <input type="checkbox" checked={smtpSecure} onChange={(e) => setSmtpSecure(e.target.checked)} />
                      Secure SSL/TLS
                    </label>
                  </div>
                </div>
              </div>
            )}

            <div className="form-group">
              <label>Email Subject</label>
              <input 
                type="text" 
                placeholder="e.g. Workshop Participation Certificate" 
                value={subject} 
                onChange={(e) => setSubject(e.target.value)} 
              />
            </div>

            <div className="form-group">
              <label>Email Message Template (HTML / Plain text)</label>
              <textarea 
                value={bodyTemplate} 
                onChange={(e) => setBodyTemplate(e.target.value)}
                placeholder="Dear {{name}}, ..."
              />
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Use <code>{"{{name}}"}</code> to insert the participant's name dynamically.</span>
            </div>
          </div>
        </section>

        {/* Right Side: Preview & Progress Reporting */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          
          {/* Card 4: Template Preview and Coordinates Mapping */}
          <div className="card preview-card">
            <h2 className="card-title">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
              Interactive Certificate Canvas Preview
            </h2>
            <div className="coordinate-badge">
              Resolution: {naturalWidth ? `${naturalWidth}x${naturalHeight}px` : 'Not loaded'} | Placement: ({x}, {y})
            </div>

            <div className="preview-container" ref={previewContainerRef}>
              {previewUrl ? (
                <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <img 
                    ref={imageRef}
                    src={previewUrl} 
                    alt="Certificate Template" 
                    className="template-img-preview"
                    onLoad={handleImageLoaded}
                  />
                  {naturalWidth > 0 && (
                    <div 
                      className="draggable-name-overlay"
                      style={getDraggableStyles()}
                      onMouseDown={handleMouseDown}
                    >
                      Jane Doe
                    </div>
                  )}
                </div>
              ) : (
                <div className="preview-placeholder">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"/></svg>
                  <p>Please upload a certificate template image to inspect the visual placement coordinate system.</p>
                </div>
              )}
            </div>
            
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button 
                type="button" 
                className="btn btn-secondary" 
                onClick={fetchStatus}
                disabled={taskStatus === 'processing'}
              >
                Refresh Task Status
              </button>
              
              <a 
                href={`${API_BASE}/preview?x=${x}&y=${y}&fontFamily=${fontFamily}&fontSize=${fontSize}&fontColor=${encodeURIComponent(fontColor)}&bold=${bold}&italic=${italic}&textAlignment=${textAlignment}&previewName=${encodeURIComponent('Jane Doe')}`}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
                style={{ textDecoration: 'none' }}
              >
                Inspect PNG Render
              </a>
            </div>
          </div>

          {/* Action Trigger Area */}
          <div className="card" style={{ gap: '16px' }}>
            <h2 className="card-title">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg>
              4. Generate & Distribute
            </h2>

            <div className="btn-group">
              <button 
                onClick={handleGenerateOnly} 
                className="btn btn-secondary" 
                disabled={!hasUploadedFiles || taskStatus === 'processing'}
              >
                Generate Certificates Only (No Mail)
              </button>

              <button 
                onClick={handleSendEmails} 
                className="btn btn-primary btn-success" 
                disabled={!hasUploadedFiles || taskStatus === 'processing'}
              >
                Generate & Send Emails
              </button>
            </div>

            {taskStatus === 'processing' && (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', color: '#818cf8', fontWeight: '500', fontSize: '14px' }} className="pulse">
                <span className="upload-zone-spin">⚙️</span>
                Job currently running in background: {currentAction === 'generate' ? 'Generating files...' : currentAction === 'retry' ? 'Retrying emails...' : 'Mailing participants...'}
              </div>
            )}

            {taskStatus === 'completed' && (
              <div style={{ color: 'var(--success)', fontWeight: '600', fontSize: '14px' }}>
                ✓ Last batch task completed successfully!
              </div>
            )}

            {taskStatus === 'failed' && (
              <div style={{ color: 'var(--error)', fontWeight: '600', fontSize: '14px' }}>
                ✗ Task failed: {errorMessage}
              </div>
            )}
          </div>

          {/* Card 5: Real-time Status Panel */}
          <div className="card">
            <h2 className="card-title">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
              5. Task Progress & Reports
            </h2>

            <div className="stats-grid">
              <div className="stat-item">
                <div className="stat-label">Total List</div>
                <div className="stat-value">{totalParticipants}</div>
              </div>
              <div className="stat-item">
                <div className="stat-label">Generated</div>
                <div className="stat-value">{genCount}</div>
              </div>
              <div className="stat-item success">
                <div className="stat-label">Mails Sent</div>
                <div className="stat-value">{sentCount}</div>
              </div>
              <div className="stat-item error">
                <div className="stat-label">Failed</div>
                <div className="stat-value">{failedCount}</div>
              </div>
            </div>

            {/* Progress bar */}
            {(taskStatus === 'processing' || totalParticipants > 0) && (
              <div className="progress-container">
                <div className="progress-label-row">
                  <span>Batch Completion Progress</span>
                  <span>{getProgressPercentage()}% ({currentAction === 'generate' ? genCount : (sentCount + failedCount)}/{totalParticipants})</span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${getProgressPercentage()}%` }}></div>
                </div>
              </div>
            )}

            {/* Console Log Screen */}
            <div className="console-container">
              <div className="console-title-row">
                <label>Terminal Operation Logs (Max 100 entries)</label>
                {failedCount > 0 && taskStatus !== 'processing' && (
                  <button 
                    onClick={handleRetryFailed} 
                    className="btn btn-danger" 
                    style={{ padding: '4px 10px', fontSize: '11px', borderRadius: '4px' }}
                  >
                    Retry Failed Emails ({failedCount})
                  </button>
                )}
              </div>
              <div className="console-screen">
                {logs.length === 0 ? (
                  <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Waiting for actions...</span>
                ) : (
                  [...logs].reverse().map((log, index) => (
                    <div className={`console-line ${log.status}`} key={index}>
                      <span className="timestamp">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                      <span>({log.action}) <strong>{log.name}</strong> - {log.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Downloads bar */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '8px' }}>
              <a 
                href={`${API_BASE}/download/zip`} 
                download
                className="btn btn-secondary" 
                style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', pointerEvents: genCount === 0 ? 'none' : 'auto', opacity: genCount === 0 ? 0.5 : 1 }}
              >
                📥 Download ZIP (All PNGs)
              </a>

              <a 
                href={`${API_BASE}/download/csv`} 
                download
                className="btn btn-secondary" 
                style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', pointerEvents: logs.length === 0 ? 'none' : 'auto', opacity: logs.length === 0 ? 0.5 : 1 }}
              >
                📊 Download CSV Log Report
              </a>
            </div>
          </div>

        </section>
      </main>
    </div>
  );
}

export default App;
