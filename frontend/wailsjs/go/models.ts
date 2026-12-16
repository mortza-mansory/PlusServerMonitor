export namespace main {
	
	export class ConnectResult {
	    Metrics: model.Metrics;
	    Error: string;
	
	    static createFrom(source: any = {}) {
	        return new ConnectResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.Metrics = this.convertValues(source["Metrics"], model.Metrics);
	        this.Error = source["Error"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class ServicesResult {
	    Services: model.Service[];
	    Error: string;
	
	    static createFrom(source: any = {}) {
	        return new ServicesResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.Services = this.convertValues(source["Services"], model.Service);
	        this.Error = source["Error"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

export namespace model {
	
	export class ProcessInfo {
	    PID: number;
	    Name: string;
	    CPU: number;
	    Mem: number;
	
	    static createFrom(source: any = {}) {
	        return new ProcessInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.PID = source["PID"];
	        this.Name = source["Name"];
	        this.CPU = source["CPU"];
	        this.Mem = source["Mem"];
	    }
	}
	export class Metrics {
	    CPUPercent: number;
	    RAMPercent: number;
	    RAMUsedGB: number;
	    RAMTotalGB: number;
	    DiskPercent: number;
	    Uptime: string;
	    Load: string;
	    TrafficIn: string;
	    TrafficOut: string;
	    Swap: string;
	    Processes: string;
	    OS: string;
	    Windows: boolean;
	    TopProcesses: ProcessInfo[];
	
	    static createFrom(source: any = {}) {
	        return new Metrics(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.CPUPercent = source["CPUPercent"];
	        this.RAMPercent = source["RAMPercent"];
	        this.RAMUsedGB = source["RAMUsedGB"];
	        this.RAMTotalGB = source["RAMTotalGB"];
	        this.DiskPercent = source["DiskPercent"];
	        this.Uptime = source["Uptime"];
	        this.Load = source["Load"];
	        this.TrafficIn = source["TrafficIn"];
	        this.TrafficOut = source["TrafficOut"];
	        this.Swap = source["Swap"];
	        this.Processes = source["Processes"];
	        this.OS = source["OS"];
	        this.Windows = source["Windows"];
	        this.TopProcesses = this.convertValues(source["TopProcesses"], ProcessInfo);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	
	export class Service {
	    Name: string;
	    Status: string;
	    CPU: string;
	    RAM: string;
	    RAMMB: number;
	
	    static createFrom(source: any = {}) {
	        return new Service(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.Name = source["Name"];
	        this.Status = source["Status"];
	        this.CPU = source["CPU"];
	        this.RAM = source["RAM"];
	        this.RAMMB = source["RAMMB"];
	    }
	}

}

