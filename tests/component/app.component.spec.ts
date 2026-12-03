import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { AppComponent } from '../../src/app/app.component';

describe('AppComponent', () => {
  let fixture: ComponentFixture<AppComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([]), provideTranslateService({ fallbackLang: 'pt-BR' })],
    }).compileComponents();

    fixture = TestBed.createComponent(AppComponent);
  });

  it('should create the root component', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the router outlet', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('router-outlet')).toBeTruthy();
  });
});
